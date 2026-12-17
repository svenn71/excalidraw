import { clearAppStateForLocalStorage } from "@excalidraw/excalidraw/appState";
import { loadFromBlob } from "@excalidraw/excalidraw/data/blob";
import { fileOpen } from "@excalidraw/excalidraw/data/filesystem";

import { TAB_ID, TAB_ID_STORAGE_KEY } from "../app_constants";

import { LocalData } from "./LocalData";

export type StoredDrawing = {
  id: string;
  elementCount: number;
  lastModified: number | null;
  isCurrent: boolean;
};

// the scene keys are "<base>-<tabId>"; the elements key's base is "excalidraw"
const ELEMENTS_KEY_RE = /^excalidraw-([a-z0-9]{8})$/;

const keysFor = (id: string) => [
  `excalidraw-${id}`,
  `excalidraw-state-${id}`,
  `excalidraw-collab-${id}`,
  `version-dataState-${id}`,
  `version-files-${id}`,
];

export const listStoredDrawings = (): StoredDrawing[] => {
  const drawings: StoredDrawing[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const match = ELEMENTS_KEY_RE.exec(localStorage.key(i) || "");
      if (!match) {
        continue;
      }
      const id = match[1];
      let elementCount = 0;
      try {
        const elements = JSON.parse(
          localStorage.getItem(`excalidraw-${id}`) || "[]",
        );
        elementCount = Array.isArray(elements)
          ? elements.filter((el) => !el.isDeleted).length
          : 0;
      } catch {}
      const ts = Number(localStorage.getItem(`version-dataState-${id}`));
      drawings.push({
        id,
        elementCount,
        lastModified: ts > 0 ? ts : null,
        isCurrent: id === TAB_ID,
      });
    }
  } catch (error) {
    console.error(error);
  }
  return drawings.sort(
    (a, b) =>
      Number(b.isCurrent) - Number(a.isCurrent) ||
      (b.lastModified ?? 0) - (a.lastModified ?? 0),
  );
};

/** Makes this tab use another stored drawing. Reloads the page. */
export const openStoredDrawing = (id: string) => {
  // write the current drawing out first so nothing is lost
  LocalData.flushSave();
  sessionStorage.setItem(TAB_ID_STORAGE_KEY, id);
  window.location.reload();
};

export const deleteStoredDrawing = (id: string) => {
  for (const key of keysFor(id)) {
    localStorage.removeItem(key);
  }
};

/**
 * Lets the user pick a file from disk and opens it in a new browser tab, which
 * gets its own storage id.
 */
export const openFileInNewTab = async (): Promise<
  "opened" | "cancelled" | "blocked"
> => {
  let file: File;
  try {
    file = await fileOpen({ description: "Excalidraw files" });
  } catch (error: any) {
    if (error?.name === "AbortError") {
      return "cancelled";
    }
    throw error;
  }
  const { elements, appState, files } = await loadFromBlob(file, null, null);

  const id = Math.random().toString(36).slice(2, 10).padEnd(8, "0");
  // images live in IndexedDB, keyed by file id, shared between tabs
  await LocalData.fileStorage.saveFiles({ elements, files });
  localStorage.setItem(
    `excalidraw-${id}`,
    JSON.stringify(elements.filter((el) => !el.isDeleted)),
  );
  localStorage.setItem(
    `excalidraw-state-${id}`,
    JSON.stringify(clearAppStateForLocalStorage(appState)),
  );
  localStorage.setItem(`version-dataState-${id}`, JSON.stringify(Date.now()));

  const url = new URL(window.location.href);
  url.hash = "";
  url.search = `?tab=${id}`;
  if (!window.open(url.toString(), "_blank")) {
    // blocked: don't leave an orphan behind
    deleteStoredDrawing(id);
    return "blocked";
  }
  return "opened";
};
