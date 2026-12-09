// The /block command as Discord sees it (names, options, descriptions).

const SUB_COMMAND = 1;
const STRING = 3;
const INTEGER = 4;
const oceans = ["Cerulean", "Emerald", "Meridian", "Obsidian"].map((o) => ({ name: o, value: o }));

const pirate = { type: STRING, name: "pirate", description: "Pirate name, e.g. Tbarry or Yassenn-West", required: true, max_length: 40 };
const ocean = (required: boolean) => ({ type: STRING, name: "ocean", description: "Ocean", required, choices: oceans });

export const COMMANDS = [
  {
    name: "block",
    description: "Manage the IC pirate blocklist",
    contexts: [0], // servers only, not DMs
    options: [
      {
        type: SUB_COMMAND,
        name: "add",
        description: "Add a pirate to the blocklist",
        options: [
          pirate,
          ocean(true),
          { type: STRING, name: "reason", description: "Short in-game reason", required: true, max_length: 200 },
          { type: INTEGER, name: "days", description: "Remove automatically after this many days", min_value: 1, max_value: 365 },
        ],
      },
      { type: SUB_COMMAND, name: "remove", description: "Remove a pirate from the blocklist", options: [pirate, ocean(true)] },
      { type: SUB_COMMAND, name: "restore", description: "Undo the last removal of a pirate", options: [pirate, ocean(true)] },
      {
        type: SUB_COMMAND,
        name: "reason",
        description: "Change the reason on a listed pirate",
        options: [pirate, ocean(true), { type: STRING, name: "reason", description: "New in-game reason", required: true, max_length: 200 }],
      },
      { type: SUB_COMMAND, name: "info", description: "Show a pirate's blocklist history", options: [pirate, ocean(false)] },
      { type: SUB_COMMAND, name: "list", description: "Show everyone on the blocklist", options: [ocean(false)] },
    ],
  },
];

