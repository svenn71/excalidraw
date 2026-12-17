import { isTextElement, newTextElement } from "@excalidraw/element";
import { Dialog } from "@excalidraw/excalidraw/components/Dialog";
import { TextField } from "@excalidraw/excalidraw/components/TextField";
import {
  CaptureUpdateAction,
  useExcalidrawAPI,
} from "@excalidraw/excalidraw/index";
import { sceneCoordsToViewportCoords } from "@excalidraw/common";
import { useEffect, useRef, useState } from "react";

import type { ExcalidrawTextElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { atom, useAtom } from "../app-jotai";
import { EMOJI_CATEGORIES, searchEmojis } from "../data/emojis";

import "./EmojiPickerDialog.scss";

export const emojiPickerDialogAtom = atom<{ isOpen: boolean }>({
  isOpen: false,
});

const EMOJI_FONT_SIZE = 48;

type Caret = { elementId: string; start: number; end: number };

/**
 * Opening the menu makes the text editor submit and close, which loses the
 * caret. So we remember where it was while the editor is active.
 */
const useTextCaretTracker = (excalidrawAPI: ExcalidrawImperativeAPI | null) => {
  const caret = useRef<Caret | null>(null);
  useEffect(() => {
    if (!excalidrawAPI) {
      return;
    }
    const record = () => {
      const el = document.activeElement;
      const editing = excalidrawAPI.getAppState().editingTextElement;
      if (
        editing &&
        el instanceof HTMLTextAreaElement &&
        el.classList.contains("excalidraw-wysiwyg")
      ) {
        caret.current = {
          elementId: editing.id,
          start: el.selectionStart,
          end: el.selectionEnd,
        };
      }
    };
    // the record is only valid until the user does something else: clicking
    // the canvas, or ending the edit from the keyboard (Escape, Ctrl+Enter)
    const forget = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        const inEditor =
          event.target instanceof HTMLTextAreaElement &&
          event.target.classList.contains("excalidraw-wysiwyg");
        const endsEdit =
          event.key === "Escape" ||
          (event.key === "Enter" && (event.ctrlKey || event.metaKey));
        if (inEditor && !endsEdit) {
          return;
        }
      } else if (!(event.target instanceof HTMLCanvasElement)) {
        return;
      }
      caret.current = null;
    };
    const events = ["keyup", "pointerup", "input", "select", "focusin"];
    events.forEach((e) => document.addEventListener(e, record, true));
    document.addEventListener("pointerdown", forget, true);
    document.addEventListener("keydown", forget, true);
    return () => {
      events.forEach((e) => document.removeEventListener(e, record, true));
      document.removeEventListener("pointerdown", forget, true);
      document.removeEventListener("keydown", forget, true);
    };
  }, [excalidrawAPI]);
  return caret;
};

/**
 * The element whose text should receive the emoji: the one that was being
 * edited (or its container) if it's still selected.
 */
const findTargetText = (api: ExcalidrawImperativeAPI, caret: Caret | null) => {
  const appState = api.getAppState();
  const elements = api.getSceneElements();
  const byId = new Map(elements.map((el) => [el.id, el]));
  const isSelected = (id: string) => !!appState.selectedElementIds[id];

  let text: ExcalidrawTextElement | null = null;
  if (caret) {
    const el = byId.get(caret.elementId);
    if (el && isTextElement(el)) {
      text = el;
    }
  }
  if (!text) {
    const selected = elements.filter((el) => isSelected(el.id));
    if (selected.length === 1) {
      const el = selected[0];
      if (isTextElement(el)) {
        text = el;
      } else if (el.boundElements) {
        const bound = el.boundElements.find((b) => b.type === "text");
        const boundEl = bound && byId.get(bound.id);
        if (boundEl && isTextElement(boundEl)) {
          text = boundEl;
        }
      }
    }
  }
  if (!text) {
    return null;
  }
  const container = text.containerId ? byId.get(text.containerId) : null;
  return { text, anchor: container ?? text };
};

/** Reopens the text editor on the element and inserts at the caret. */
const insertIntoText = (
  api: ExcalidrawImperativeAPI,
  target: NonNullable<ReturnType<typeof findTargetText>>,
  caret: Caret | null,
  emoji: string,
) => {
  const appState = api.getAppState();
  const { anchor } = target;
  const { x, y } = sceneCoordsToViewportCoords(
    {
      sceneX: anchor.x + anchor.width / 2,
      sceneY: anchor.y + anchor.height / 2,
    },
    appState,
  );
  const canvas = document.querySelector<HTMLCanvasElement>(
    "canvas.excalidraw__canvas.interactive",
  );
  if (!canvas) {
    return false;
  }
  canvas.dispatchEvent(
    new MouseEvent("dblclick", {
      bubbles: true,
      clientX: x,
      clientY: y,
    }),
  );

  const started = Date.now();
  const tryInsert = () => {
    const editor = document.querySelector<HTMLTextAreaElement>(
      "textarea.excalidraw-wysiwyg",
    );
    if (!editor) {
      if (Date.now() - started < 1000) {
        requestAnimationFrame(tryInsert);
      }
      return;
    }
    editor.focus();
    const sameElement = caret?.elementId === target.text.id;
    const start = sameElement
      ? Math.min(caret!.start, editor.value.length)
      : editor.value.length;
    const end = sameElement ? Math.min(caret!.end, editor.value.length) : start;
    editor.setSelectionRange(start, end);
    // goes through the browser's input pipeline, so the editor sees it as typing
    document.execCommand("insertText", false, emoji);
  };
  // let the dialog finish closing (it returns focus on unmount)
  setTimeout(tryInsert, 50);
  return true;
};

const Inner = ({
  onClose,
  caret,
}: {
  onClose: () => void;
  caret: React.MutableRefObject<Caret | null>;
}) => {
  const excalidrawAPI = useExcalidrawAPI();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(0);

  const emojis = query.trim()
    ? searchEmojis(query)
    : EMOJI_CATEGORIES[category].entries.map((e) => e.slice(0, e.indexOf(" ")));

  const insert = (emoji: string) => {
    if (!excalidrawAPI) {
      return;
    }
    const target = findTargetText(excalidrawAPI, caret.current);
    if (target) {
      const savedCaret = caret.current;
      caret.current = null;
      onClose();
      // wait until the dialog is gone so it doesn't take the focus back
      setTimeout(() => {
        if (!insertIntoText(excalidrawAPI, target, savedCaret, emoji)) {
          onClose();
        }
      }, 0);
      return;
    }
    const appState = excalidrawAPI.getAppState();
    const text = newTextElement({
      text: emoji,
      fontSize: EMOJI_FONT_SIZE,
      fontFamily: appState.currentItemFontFamily,
      x: 0,
      y: 0,
      strokeColor: appState.currentItemStrokeColor,
    });
    // center it in the visible part of the canvas
    const centerX = appState.width / 2 / appState.zoom.value - appState.scrollX;
    const centerY =
      appState.height / 2 / appState.zoom.value - appState.scrollY;
    const element = {
      ...text,
      x: centerX - text.width / 2,
      y: centerY - text.height / 2,
    };
    excalidrawAPI.updateScene({
      elements: [...excalidrawAPI.getSceneElementsIncludingDeleted(), element],
      appState: { selectedElementIds: { [element.id]: true } },
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    onClose();
  };

  return (
    <Dialog onCloseRequest={onClose} title="Insert emoji" size="small">
      <div className="EmojiPicker">
        <TextField
          placeholder="Search, e.g. heart"
          value={query}
          onChange={setQuery}
        />
        {!query.trim() && (
          <div className="EmojiPicker__tabs">
            {EMOJI_CATEGORIES.map((c, i) => (
              <button
                key={c.name}
                type="button"
                className={i === category ? "active" : ""}
                onClick={() => setCategory(i)}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}
        <div className="EmojiPicker__grid">
          {emojis.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => insert(emoji)}
              title={emoji}
            >
              {emoji}
            </button>
          ))}
          {emojis.length === 0 && <p>No matches.</p>}
        </div>
      </div>
    </Dialog>
  );
};

export const EmojiPickerDialog = () => {
  const excalidrawAPI = useExcalidrawAPI();
  // always mounted, so the caret is known before the dialog opens
  const caret = useTextCaretTracker(excalidrawAPI);
  const [state, setState] = useAtom(emojiPickerDialogAtom);
  if (!state.isOpen) {
    return null;
  }
  return <Inner onClose={() => setState({ isOpen: false })} caret={caret} />;
};
