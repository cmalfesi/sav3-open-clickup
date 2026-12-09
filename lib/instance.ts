import config from "../.openai/instance.json";

export const instance = {
  name: config.name,
  initialization: config.initialization as "restore" | "empty",
};

// IDs are local to each instance's independent database.
export const workspaceId = "90132980889";
export const initializationStateId = "backup-2026-10-30";
