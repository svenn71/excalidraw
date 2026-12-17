import {
  loginIcon,
  ExcalLogo,
  eyeIcon,
  LoadIcon,
  TextIcon,
} from "@excalidraw/excalidraw/components/icons";
import { useI18n } from "@excalidraw/excalidraw/i18n";
import { MainMenu, useExcalidrawAPI } from "@excalidraw/excalidraw/index";
import React from "react";

import { isDevEnv } from "@excalidraw/common";

import type { Theme } from "@excalidraw/element/types";

import { LanguageList } from "../app-language/LanguageList";
import { isExcalidrawPlusSignedUser } from "../app_constants";

import { useSetAtom } from "../app-jotai";

import { openFileInNewTab } from "../data/storedDrawings";

import { saveDebugState } from "./DebugCanvas";
import { emojiPickerDialogAtom } from "./EmojiPickerDialog";
import { storedDrawingsDialogAtom } from "./StoredDrawingsDialog";

export const AppMainMenu: React.FC<{
  onCollabDialogOpen: () => any;
  isCollaborating: boolean;
  isCollabEnabled: boolean;
  theme: Theme | "system";
  refresh: () => void;
}> = React.memo((props) => {
  const { t } = useI18n();
  const excalidrawAPI = useExcalidrawAPI();
  const setStoredDrawingsDialog = useSetAtom(storedDrawingsDialogAtom);
  const setEmojiPickerDialog = useSetAtom(emojiPickerDialogAtom);
  return (
    <MainMenu>
      <MainMenu.DefaultItems.LoadScene />
      <MainMenu.Item
        icon={LoadIcon}
        onSelect={async () => {
          try {
            if ((await openFileInNewTab()) === "blocked") {
              excalidrawAPI?.setToast({
                message: "The browser blocked the new tab. Allow pop-ups.",
                closable: true,
              });
            }
          } catch (error: any) {
            excalidrawAPI?.setToast({
              message: `Could not open file: ${error?.message ?? error}`,
              closable: true,
            });
          }
        }}
      >
        Open file in new tab…
      </MainMenu.Item>
      <MainMenu.Item
        icon={TextIcon}
        onSelect={() => setEmojiPickerDialog({ isOpen: true })}
      >
        Insert emoji…
      </MainMenu.Item>
      <MainMenu.Item
        icon={LoadIcon}
        onSelect={() => setStoredDrawingsDialog({ isOpen: true })}
      >
        Stored drawings…
      </MainMenu.Item>
      <MainMenu.DefaultItems.SaveToActiveFile />
      <MainMenu.DefaultItems.Export />
      <MainMenu.DefaultItems.SaveAsImage />
      {props.isCollabEnabled && (
        <MainMenu.DefaultItems.LiveCollaborationTrigger
          isCollaborating={props.isCollaborating}
          onSelect={() => props.onCollabDialogOpen()}
        />
      )}
      <MainMenu.DefaultItems.CommandPalette className="highlighted" />
      <MainMenu.DefaultItems.SearchMenu />
      <MainMenu.DefaultItems.Help />
      <MainMenu.DefaultItems.ClearCanvas />
      <MainMenu.Separator />
      <MainMenu.ItemLink
        icon={ExcalLogo}
        href={`${
          import.meta.env.VITE_APP_PLUS_LP
        }/plus?utm_source=excalidraw&utm_medium=app&utm_content=hamburger`}
        className=""
      >
        Excalidraw+
      </MainMenu.ItemLink>
      <MainMenu.DefaultItems.Socials />
      <MainMenu.ItemLink
        icon={loginIcon}
        href={`${import.meta.env.VITE_APP_PLUS_APP}${
          isExcalidrawPlusSignedUser ? "" : "/sign-up"
        }?utm_source=signin&utm_medium=app&utm_content=hamburger`}
        className="highlighted"
      >
        {isExcalidrawPlusSignedUser ? t("labels.signIn") : t("labels.signUp")}
      </MainMenu.ItemLink>
      {isDevEnv() && (
        <MainMenu.Item
          icon={eyeIcon}
          onSelect={() => {
            if (window.visualDebug) {
              delete window.visualDebug;
              saveDebugState({ enabled: false });
            } else {
              window.visualDebug = { data: [] };
              saveDebugState({ enabled: true });
            }
            props?.refresh();
          }}
        >
          Visual Debug
        </MainMenu.Item>
      )}
      <MainMenu.Separator />
      <MainMenu.DefaultItems.Preferences />
      <MainMenu.DefaultItems.ToggleTheme allowSystemTheme theme={props.theme} />
      <MainMenu.ItemCustom>
        <LanguageList style={{ width: "100%" }} />
      </MainMenu.ItemCustom>
      <MainMenu.DefaultItems.ChangeCanvasBackground />
    </MainMenu>
  );
});
