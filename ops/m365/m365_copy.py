#!/usr/bin/env python3
"""
Copies mail from Microsoft 365 (Microsoft Graph, app-only) into MailTide (mailcow) over IMAP.

Runs on the mail server. Reads M365_TENANT_ID, M365_CLIENT_ID, M365_CLIENT_SECRET from
/root/m365-migration.env (never printed). Each message is copied as its original MIME file,
with its received date, read state and flag.

  inventory                       list mailboxes with folder counts and sizes (read only)
  copy --user a@b --pass-file F   copy one mailbox; the target password is read from file F
       [--imap-host 127.0.0.1] [--dry-run]
Copying is resumable: copied message ids are kept in /root/m365-state/<user>.done, so running
copy again only adds what is new (the catch-up after the DNS switch).
"""
import argparse, email.utils, imaplib, json, os, sys, time, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timezone

ENV = "/root/m365-migration.env"
STATE = "/root/m365-state"
GRAPH = "https://graph.microsoft.com/v1.0"
# Microsoft's well-known folders and where they go in MailTide.
WELL_KNOWN = {"inbox": "INBOX", "sentitems": "Sent", "drafts": "Drafts", "deleteditems": "Trash",
              "junkemail": "Junk", "archive": "Archive", "outbox": None, "conversationhistory": None,
              "syncissues": None}
SKIP_NAMES = {"Conversation History", "Sync Issues", "Outbox", "RSS Feeds", "RSS Subscriptions"}


def load_env():
    vals = {}
    with open(ENV) as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                vals[k.strip()] = v.strip()
    for k in ("M365_TENANT_ID", "M365_CLIENT_ID", "M365_CLIENT_SECRET"):
        if not vals.get(k):
            sys.exit(f"{k} is missing in {ENV}")
    return vals


class Graph:
    def __init__(self, env):
        self.env = env
        self.token = None
        self.expires = 0

    def _token(self):
        if self.token and time.time() < self.expires - 120:
            return self.token
        body = urllib.parse.urlencode({
            "client_id": self.env["M365_CLIENT_ID"], "client_secret": self.env["M365_CLIENT_SECRET"],
            "scope": "https://graph.microsoft.com/.default", "grant_type": "client_credentials",
        }).encode()
        url = f"https://login.microsoftonline.com/{self.env['M365_TENANT_ID']}/oauth2/v2.0/token"
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=body), timeout=30) as r:
                d = json.load(r)
        except urllib.error.HTTPError as e:
            err = json.loads(e.read() or b"{}")
            sys.exit(f"Microsoft refused the sign-in: {err.get('error')}: {(err.get('error_description') or '').splitlines()[0]}")
        self.token, self.expires = d["access_token"], time.time() + int(d.get("expires_in", 3600))
        return self.token

    def get(self, path, raw=False):
        url = path if path.startswith("http") else GRAPH + path
        for attempt in range(8):
            req = urllib.request.Request(url, headers={"Authorization": "Bearer " + self._token()})
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    data = r.read()
                    return data if raw else json.loads(data)
            except urllib.error.HTTPError as e:
                if e.code in (429, 503, 504):
                    wait = int(e.headers.get("Retry-After") or 2 ** attempt)
                    time.sleep(min(wait, 120))
                    continue
                detail = e.read()[:300].decode(errors="replace")
                raise RuntimeError(f"Graph {e.code} on {url.split('?')[0]}: {detail}")
            except (urllib.error.URLError, TimeoutError):
                time.sleep(2 ** attempt)
        raise RuntimeError(f"Graph kept failing on {url.split('?')[0]}")

    def pages(self, path):
        url = path
        while url:
            d = self.get(url)
            yield from d.get("value", [])
            url = d.get("@odata.nextLink")


def folders(g, uid):
    """All mail folders with their MailTide names (parents joined with '/')."""
    ids = {}
    for wk in WELL_KNOWN:
        try:
            ids[g.get(f"/users/{uid}/mailFolders/{wk}?$select=id")["id"]] = wk
        except RuntimeError:
            pass
    out = []

    def walk(path, prefix):
        # Folder size is the MAPI property PR_MESSAGE_SIZE_EXTENDED (Long 0x0E08); v1.0 has no size field.
        q = "?$top=100&$select=id,displayName,totalItemCount,childFolderCount&$expand=singleValueExtendedProperties($filter=id%20eq%20%27Long%200x0E08%27)"
        for f in g.pages(path + q):
            size = next((int(x["value"]) for x in f.get("singleValueExtendedProperties", []) if x.get("value")), 0)
            wk = ids.get(f["id"])
            if wk:
                target = WELL_KNOWN[wk]
            elif f["displayName"] in SKIP_NAMES and not prefix:
                target = None
            else:
                target = (prefix + "/" if prefix else "") + f["displayName"].replace("/", "-")
            out.append({"id": f["id"], "name": f["displayName"], "target": target,
                        "count": f.get("totalItemCount", 0), "bytes": size})
            if f.get("childFolderCount"):
                walk(f"/users/{uid}/mailFolders/{f['id']}/childFolders", target or f["displayName"])

    walk(f"/users/{uid}/mailFolders", "")
    return out


def cmd_inventory(g):
    users = [u for u in g.pages("/users?$top=100&$select=id,displayName,userPrincipalName,mail,accountEnabled,proxyAddresses,assignedLicenses,userType")
             if u.get("userType") != "Guest"]  # guests (#EXT#) have no mailbox in this tenant
    total = 0
    print(f"{'Account':40} {'Name':28} {'On':3} {'Items':>8} {'Size MB':>9}  Aliases")
    for u in sorted(users, key=lambda x: x["userPrincipalName"].lower()):
        aliases = [p[5:] for p in u.get("proxyAddresses", []) if p.lower().startswith("smtp:") and p[5:].lower() != (u.get("mail") or "").lower()]
        try:
            fs = folders(g, u["id"])
            items, size = sum(f["count"] for f in fs), sum(f["bytes"] for f in fs)
        except RuntimeError as e:
            items, size = "-", 0
            aliases.append("NO MAILBOX: " + str(e)[:200])
        total += size
        print(f"{u['userPrincipalName'][:40]:40} {(u.get('displayName') or '')[:28]:28} {'yes' if u.get('accountEnabled') else 'no':3} "
              f"{items:>8} {size / 1048576:>9.1f}  {', '.join(aliases)}")
    print(f"\nTotal mail: {total / 1048576:.1f} MB in {len(users)} accounts")


def imap_date(iso):
    d = datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone(timezone.utc)
    return imaplib.Time2Internaldate(d.timestamp())


def cmd_copy(g, a):
    os.makedirs(STATE, mode=0o700, exist_ok=True)
    done_path = os.path.join(STATE, a.user.lower() + ".done")
    done = set(open(done_path).read().split()) if os.path.exists(done_path) else set()
    u = g.get(f"/users/{urllib.parse.quote(a.user)}?$select=id,userPrincipalName")
    fs = [f for f in folders(g, u["id"]) if f["target"]]
    m = None
    if not a.dry_run:
        password = open(a.pass_file).read().strip()
        m = imaplib.IMAP4_SSL(a.imap_host, 993) if a.imap_port == 993 else imaplib.IMAP4(a.imap_host, a.imap_port)
        if a.imap_port != 993:
            m.starttls()
        m.login(a.user, password)
    log = open(done_path, "a")
    copied = skipped = failed = 0
    for f in fs:
        if m:
            m.create(f'"{f["target"]}"')  # fails harmlessly when it exists
            m.subscribe(f'"{f["target"]}"')
        n = 0
        sel = "$select=id,receivedDateTime,isRead,flag&$top=100"
        # Oldest first, so the mail server numbers messages in date order (lists sorted by number show newest on top).
        msgs = sorted(g.pages(f"/users/{u['id']}/mailFolders/{f['id']}/messages?{sel}"), key=lambda x: x.get("receivedDateTime") or "")
        for msg in msgs:
            if msg["id"] in done:
                skipped += 1
                continue
            if a.dry_run:
                n += 1
                continue
            try:
                mime = g.get(f"/users/{u['id']}/messages/{msg['id']}/$value", raw=True)
                flags = []
                if msg.get("isRead"):
                    flags.append("\\Seen")
                if (msg.get("flag") or {}).get("flagStatus") == "flagged":
                    flags.append("\\Flagged")
                if f["target"] == "Drafts":
                    flags.append("\\Draft")
                typ, resp = m.append(f'"{f["target"]}"', "(" + " ".join(flags) + ")", imap_date(msg["receivedDateTime"]), mime)
                if typ != "OK":
                    raise RuntimeError(resp)
                log.write(msg["id"] + "\n")
                log.flush()
                n += 1
            except Exception as e:  # keep going; the message is retried on the next run
                failed += 1
                print(f"  ! {f['target']}: {str(e)[:160]}", file=sys.stderr)
        copied += n
        print(f"{f['target']:40} Microsoft {f['count']:>6}  copied now {n:>6}")
    if m:
        m.logout()
    print(f"\n{a.user}: copied {copied}, already there {skipped}, failed {failed}" + (" (dry run)" if a.dry_run else ""))


def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("inventory")
    c = sub.add_parser("copy")
    c.add_argument("--user", required=True)
    c.add_argument("--pass-file")
    c.add_argument("--imap-host", default="127.0.0.1")
    c.add_argument("--imap-port", type=int, default=993)
    c.add_argument("--dry-run", action="store_true")
    a = p.parse_args()
    g = Graph(load_env())
    if a.cmd == "inventory":
        cmd_inventory(g)
    else:
        if not a.dry_run and not a.pass_file:
            sys.exit("--pass-file is needed unless --dry-run")
        cmd_copy(g, a)


if __name__ == "__main__":
    main()
