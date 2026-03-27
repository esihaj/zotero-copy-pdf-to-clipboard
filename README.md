# Copy PDF to Clipboard (Zotero 8 plugin)

## Goal
This plugin adds a context-menu action in both the main Zotero library view and the PDF reader tab:

- `Copy PDF to Clipboard`

When the user right-clicks selected items in the library or anywhere inside the PDF reader and runs the action, the plugin resolves a PDF file and puts the real file object (`application/x-moz-file`) on the system clipboard so it can be pasted into Finder, email compose windows, and similar targets.

## Behavior
- If a selected item is a PDF attachment: copy that PDF file.
- If a selected item is a parent item: find its primary child PDF attachment (first matching PDF attachment) and copy that file.
- If opened in the PDF reader: right-click the document or selections to copy that currently open PDF file immediately.
- If multiple items are selected: the first resolvable PDF is copied.
- On success: show a temporary notification with the copied filename and parent title (when applicable).

## File roles
- `manifest.json`
  Zotero WebExtension manifest (ID, version compatibility, update URL, icons).
- `bootstrap.js`
  Plugin runtime entrypoint. Registers the library item context-menu command and the reader context-menu event listener, resolves selected PDF attachment(s), copies `nsIFile` to clipboard with `nsITransferable`, and shows success notifications.
- `icons/copy.svg`
  Plugin icon used in add-on metadata and the context-menu item icon.
- `build-xpi.sh`
  Build script that packages the plugin into an installable `.xpi`.
- `install.rdf`
  Legacy manifest experiment for older packaging style. Not used by Zotero 8 install flow.

## Build
Run from the plugin folder:

```bash
./build-xpi.sh
```

Output:
- `copy-pdf-to-clipboard.xpi`

## Install
In Zotero:
1. `Tools` -> `Plugins`
2. Gear icon -> `Install Plugin From File...`
3. Select `copy-pdf-to-clipboard.xpi`
4. Restart Zotero
