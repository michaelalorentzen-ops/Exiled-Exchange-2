import type { ServerEvents } from "./server";
import type { UpdateInfo } from "../../ipc/types";

// This fork must never replace itself with a build from the upstream channel.
export class AppUpdater {
  readonly info: UpdateInfo = { state: "initial" };

  constructor(server: ServerEvents) {
    server.onEventAnyClient("CLIENT->MAIN::user-action", ({ action }) => {
      if (action === "check-for-update") {
        server.sendEventTo("broadcast", {
          name: "MAIN->CLIENT::updater-state",
          payload: { state: "error", checkedAt: Date.now() },
        });
      }
    });
  }

  checkAtStartup() {
    // Local builds have no update channel.
  }
}
