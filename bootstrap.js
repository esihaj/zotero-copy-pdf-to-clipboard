"use strict";

const { classes: Cc, interfaces: Ci } = Components;

const WINDOW_TYPE = "navigator:browser";
const ITEM_POPUP_ID = "zotero-itemmenu";
const MENUITEM_ID = "copy-pdf-to-clipboard-menuitem";
const MENUITEM_LABEL = "📋 Copy PDF to Clipboard";
const ICON_URL = "moz-extension://copy-pdf-to-clipboard@example.org/icons/copy.svg";
const TICK_ICON = "chrome://zotero/skin/tick.png";

const _windowState = new Map();

function install() {}
function uninstall() {}

async function startup() {
  await Zotero.initializationPromise;
  await Zotero.uiReadyPromise;

  const enumerator = Services.wm.getEnumerator(WINDOW_TYPE);
  while (enumerator.hasMoreElements()) {
    const win = enumerator.getNext();
    if (isZoteroWindow(win)) {
      attachMenu(win);
    }
  }

  Services.wm.addListener(windowListener);

  if (Zotero.Reader && Zotero.Reader.registerEventListener) {
    Zotero.Reader.registerEventListener("createViewContextMenu", readerContextMenuListener);
    Zotero.Reader.registerEventListener("createSelectorContextMenu", readerContextMenuListener);
    Zotero.Reader.registerEventListener("createAnnotationContextMenu", readerContextMenuListener);
  }
}

function shutdown(_, reason) {
  if (reason === APP_SHUTDOWN) return;

  Services.wm.removeListener(windowListener);

  if (Zotero.Reader && Zotero.Reader.unregisterEventListener) {
    Zotero.Reader.unregisterEventListener("createViewContextMenu", readerContextMenuListener);
    Zotero.Reader.unregisterEventListener("createSelectorContextMenu", readerContextMenuListener);
    Zotero.Reader.unregisterEventListener("createAnnotationContextMenu", readerContextMenuListener);
  }

  for (const [win] of _windowState) {
    detachMenu(win);
  }
  _windowState.clear();
}

const windowListener = {
  onOpenWindow(xulWindow) {
    const win = xulWindow.docShell.domWindow;
    win.addEventListener(
      "load",
      () => {
        if (isZoteroWindow(win)) {
          attachMenu(win);
        }
      },
      { once: true }
    );
  },
  onCloseWindow(win) {
    const domWin = win.docShell?.domWindow;
    if (domWin && _windowState.has(domWin)) {
      detachMenu(domWin);
    }
  },
  onWindowTitleChange() {}
};

const readerContextMenuListener = (event) => {
  const { reader, append } = event;
  append({
    label: MENUITEM_LABEL,
    onCommand: () => {
      try {
        const item = Zotero.Items.get(reader.itemID);
        if (!item) return;

        const selection = resolvePDFFileForItem(item);
        if (!selection) return;

        copyFileObjectToClipboard(selection.file);

        const win = Zotero.getMainWindow() || Services.wm.getMostRecentWindow(WINDOW_TYPE);
        showCopiedNotification(win, selection);
      } catch (e) {
        Zotero.logError(e);
      }
    }
  });
};

function isZoteroWindow(win) {
  return !!(win && win.ZoteroPane && win.document);
}

function attachMenu(win) {
  if (_windowState.has(win)) return;

  const doc = win.document;
  const popup = doc.getElementById(ITEM_POPUP_ID);
  if (!popup) return;

  const menuitem = doc.createXULElement("menuitem");
  menuitem.id = MENUITEM_ID;
  menuitem.setAttribute("label", MENUITEM_LABEL);

  const onCommand = () => {
    try {
      const selection = resolveFirstPDFFileFromSelection(win);
      if (!selection) return;
      copyFileObjectToClipboard(selection.file);
      showCopiedNotification(win, selection);
    } catch (e) {
      Zotero.logError(e);
    }
  };

  const onPopupShowing = () => {
    const selection = resolveFirstPDFFileFromSelection(win);
    menuitem.hidden = !selection;
    menuitem.disabled = !selection;
  };

  menuitem.addEventListener("command", onCommand);
  popup.addEventListener("popupshowing", onPopupShowing);

  popup.appendChild(menuitem);

  _windowState.set(win, { popup, menuitem, onCommand, onPopupShowing });
}

function detachMenu(win) {
  const state = _windowState.get(win);
  if (!state) return;

  state.menuitem.removeEventListener("command", state.onCommand);
  state.popup.removeEventListener("popupshowing", state.onPopupShowing);
  if (state.menuitem.parentNode) {
    state.menuitem.parentNode.removeChild(state.menuitem);
  }

  _windowState.delete(win);
}

function resolveFirstPDFFileFromSelection(win) {
  const items = win.ZoteroPane.getSelectedItems?.() || [];
  for (const item of items) {
    const selection = resolvePDFFileForItem(item);
    if (selection) return selection;
  }
  return null;
}

function resolvePDFFileForItem(item) {
  if (!item) return null;

  if (isPDFAttachmentItem(item)) {
    const file = itemToLocalFile(item);
    if (!file) return null;
    
    let parentItem = null;
    try {
      if (item.parentID) parentItem = Zotero.Items.get(item.parentID);
    } catch(e) {}

    return {
      file,
      pdfTitle: getItemDisplayTitle(item),
      sourceTitle: parentItem ? getItemDisplayTitle(parentItem) : null
    };
  }

  if (item.isRegularItem && item.isRegularItem()) {
    const attachmentIDs = item.getAttachments?.() || [];
    const attachments = Zotero.Items.get(attachmentIDs) || [];
    for (const att of attachments) {
      if (isPDFAttachmentItem(att)) {
        const file = itemToLocalFile(att);
        if (file) {
          return {
            file,
            pdfTitle: getItemDisplayTitle(att),
            sourceTitle: getItemDisplayTitle(item)
          };
        }
      }
    }
  }

  return null;
}

function isPDFAttachmentItem(item) {
  if (!item || !item.isAttachment || !item.isAttachment()) return false;
  if (typeof item.isPDFAttachment === "function") return item.isPDFAttachment();
  return item.attachmentContentType === "application/pdf";
}

function itemToLocalFile(attachmentItem) {
  const path = attachmentItem.getFilePath?.();
  if (!path) return null;

  const file = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
  file.initWithPath(path);
  if (!file.exists() || !file.isFile()) return null;
  return file;
}

function copyFileObjectToClipboard(file) {
  const transferable = Cc["@mozilla.org/widget/transferable;1"].createInstance(
    Ci.nsITransferable
  );
  transferable.init(null);
  transferable.addDataFlavor("application/x-moz-file");
  transferable.setTransferData("application/x-moz-file", file, 0);

  Services.clipboard.setData(
    transferable,
    null,
    Ci.nsIClipboard.kGlobalClipboard
  );
}

function getItemDisplayTitle(item) {
  if (!item) return "";
  if (typeof item.getDisplayTitle === "function") {
    const title = item.getDisplayTitle();
    if (title) return title;
  }
  if (typeof item.getField === "function") {
    const title = item.getField("title");
    if (title) return title;
  }
  return "";
}

function showCopiedNotification(win, selection) {
  const copiedName = selection.file?.leafName || selection.pdfTitle || "PDF";
  const sourcePart = selection.sourceTitle ? ` from "${selection.sourceTitle}"` : "";
  const text = `Copied "${copiedName}"${sourcePart}.`;

  if (win.Zotero?.ProgressWindow) {
    const pw = new win.Zotero.ProgressWindow({ closeOnClick: true });
    pw.changeHeadline("Copy PDF to Clipboard");
    const item = new pw.ItemProgress(TICK_ICON, text);
    item.setProgress(100);
    pw.show();
    pw.startCloseTimer(2500);
    return;
  }

  try {
    const alerts = Cc["@mozilla.org/alerts-service;1"].getService(Ci.nsIAlertsService);
    alerts.showAlertNotification(ICON_URL, "Copy PDF to Clipboard", text, false, "", null);
  } catch (e) {
    Zotero.debug(text);
  }
}
