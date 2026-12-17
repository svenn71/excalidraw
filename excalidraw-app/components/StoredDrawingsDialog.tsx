import { Dialog } from "@excalidraw/excalidraw/components/Dialog";
import { FilledButton } from "@excalidraw/excalidraw/components/FilledButton";
import { useState } from "react";

import { atom, useAtom } from "../app-jotai";
import {
  deleteStoredDrawing,
  listStoredDrawings,
  openStoredDrawing,
} from "../data/storedDrawings";

import "./StoredDrawingsDialog.scss";

export const storedDrawingsDialogAtom = atom<{ isOpen: boolean }>({
  isOpen: false,
});

const Inner = ({ onClose }: { onClose: () => void }) => {
  const [drawings, setDrawings] = useState(listStoredDrawings);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  return (
    <Dialog onCloseRequest={onClose} title="Stored drawings" size="small">
      <div className="StoredDrawings">
        <p className="StoredDrawings__hint">
          Each browser tab keeps its own drawing. Opening one here switches this
          tab to it (the page reloads).
        </p>
        {drawings.length === 0 && <p>No stored drawings.</p>}
        {drawings.map((d) => (
          <div className="StoredDrawings__row" key={d.id}>
            <div className="StoredDrawings__info">
              <strong>{d.id}</strong>
              {d.isCurrent && " (this tab)"}
              <div className="StoredDrawings__meta">
                {d.elementCount} element{d.elementCount === 1 ? "" : "s"}
                {d.lastModified &&
                  ` · ${new Date(d.lastModified).toLocaleString()}`}
              </div>
            </div>
            {!d.isCurrent && (
              <FilledButton
                label="Open"
                size="medium"
                onClick={() => openStoredDrawing(d.id)}
              />
            )}
            <FilledButton
              label={confirmDelete === d.id ? "Really delete?" : "Delete"}
              size="medium"
              variant="outlined"
              color={confirmDelete === d.id ? "danger" : "primary"}
              onClick={() => {
                if (confirmDelete !== d.id) {
                  setConfirmDelete(d.id);
                  return;
                }
                deleteStoredDrawing(d.id);
                setConfirmDelete(null);
                setDrawings(listStoredDrawings());
              }}
            />
          </div>
        ))}
      </div>
    </Dialog>
  );
};

export const StoredDrawingsDialog = () => {
  const [state, setState] = useAtom(storedDrawingsDialogAtom);
  if (!state.isOpen) {
    return null;
  }
  return <Inner onClose={() => setState({ isOpen: false })} />;
};
