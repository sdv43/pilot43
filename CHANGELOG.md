# [2.9.0](https://github.com/sdv43/pilot43/compare/v2.8.0...v2.9.0) (2026-12-30)

### Features

- remove skill-creator and hide built-in skills category ([27ca44e](https://github.com/sdv43/pilot43/commit/27ca44e1db1b823339d00f0f1fbc0ce5550119c3))

# [2.8.0](https://github.com/sdv43/pilot43/compare/v2.7.0...v2.8.0) (2026-12-29)

### Bug Fixes

- context report, provider retries, skill import, and KaTeX CSS ([2dd4795](https://github.com/sdv43/pilot43/commit/2dd479507b8638ad352518415c4a990a7dc3ffe4))

### Features

- add initial seed data for testing including workspaces, chats, message runs, and mock API handlers ([a0989f8](https://github.com/sdv43/pilot43/commit/a0989f828333ba1bbd90568243d6bf6027a0d31a))

# [2.7.0](https://github.com/sdv43/pilot43/compare/v2.6.0...v2.7.0) (2026-12-26)

### Features

- add skills management to workspace settings ([9470b88](https://github.com/sdv43/pilot43/commit/9470b888698e4ace70adbc0b80395a9d39b62d5e))

# [2.6.0](https://github.com/sdv43/pilot43/compare/v2.5.0...v2.6.0) (2026-12-25)

### Features

- add context report functionality with various utilities and components ([8f4996e](https://github.com/sdv43/pilot43/commit/8f4996e8ca31a8ef1dd427e09c12a85fc9ed1e58))
- implement provider error handling and retry logic ([fc5a919](https://github.com/sdv43/pilot43/commit/fc5a9190495a819f55beaedf1ccc0f8ec3325362))

# [2.5.0](https://github.com/sdv43/pilot43/compare/v2.4.0...v2.5.0) (2026-11-21)

### Features

- suggest the page selection to attach instead of the current tab ([e90d341](https://github.com/sdv43/pilot43/commit/e90d341d1d6fee9e0c4c20d7a9a78153b6907f93))

# [2.4.0](https://github.com/sdv43/pilot43/compare/v2.3.0...v2.4.0) (2026-11-21)

### Features

- context window per model, typed when the provider can't report it ([a9036e6](https://github.com/sdv43/pilot43/commit/a9036e6d7febe953ea2deea5084dbd9e85cfb901))
- harden the agent loop and let runs resume ([206b814](https://github.com/sdv43/pilot43/commit/206b8143c68c2adada1d663d1b403d22414223e5))
- summarise long chats near the context window, add /compact ([a1901d7](https://github.com/sdv43/pilot43/commit/a1901d7bf9aa6edd1c706024ed22eb997012e2be))

# [2.3.0](https://github.com/sdv43/pilot43/compare/v2.2.0...v2.3.0) (2026-11-21)

### Features

- design review fixes — contrast, "needs you" states, retries, logos and settings ([4229696](https://github.com/sdv43/pilot43/commit/422969684db90998a6c231d09ffb827efc7e4d0b))
- fold agent steps into a rolling timeline ([3278d55](https://github.com/sdv43/pilot43/commit/3278d55bd7afd3e23a1406ad9ef32ecdb6dcf763))
- one-row chat header with the chat name under the workspace ([9d12678](https://github.com/sdv43/pilot43/commit/9d1267826b1b99507692d4ac9454aad4c7192141))
- plan tab tucked behind the composer ([f449408](https://github.com/sdv43/pilot43/commit/f44940872733b59f6ad2e385122139fc1c11aa2d))

# [2.2.0](https://github.com/sdv43/pilot43/compare/v2.1.0...v2.2.0) (2026-11-09)

### Features

- collapsible provider groups in the model selector ([d2ca6b7](https://github.com/sdv43/pilot43/commit/d2ca6b79d6b8005022ea795266767002c7e9f2f1))

# [2.1.0](https://github.com/sdv43/pilot43/compare/v2.0.0...v2.1.0) (2026-11-02)

### Bug Fixes

- deleting from settings edit pages, MCP server cleanup and page context ([07de31c](https://github.com/sdv43/pilot43/commit/07de31c3201befea1cc8cdf4aea4d9d83fc8b866))
- MCP switches turning off after the first message and stuck spinners ([499f0a3](https://github.com/sdv43/pilot43/commit/499f0a3b49cf5928b8c3920b37510f149ce7acd7))

### Features

- MCP tool images, server instructions and longer resources ([6e0540f](https://github.com/sdv43/pilot43/commit/6e0540f0dd01462f2ccfcf3a32c9c53f8dda36c5))

# [2.0.0](https://github.com/sdv43/pilot43/compare/v1.5.1...v2.0.0) (2026-10-17)

### Bug Fixes

- keep caret position when typing right after autocomplete, undo or file attach ([f858c5d](https://github.com/sdv43/pilot43/commit/f858c5d6136804063877e6eb97ccf058e7b94148))

### Features

- dark theme, new toasts, disabled tool permission and Crescent icon ([7c52c61](https://github.com/sdv43/pilot43/commit/7c52c61b01f0de2342a2c399e306efb96fb14777))
- light redesign with tool approval, structured questions and prompts ([fc4d4a4](https://github.com/sdv43/pilot43/commit/fc4d4a43ab0efc6c9379aeb92ab995bb6040d78d))
- monorepo, light redesign, dark theme and tool permissions ([487ff60](https://github.com/sdv43/pilot43/commit/487ff60fe2ca34a145a2b788910a0db7120b08d9))

### BREAKING CHANGES

- the extension is restructured into a monorepo and the UI
  is redesigned. Commands are replaced by prompts (migrated automatically),
  the title-generation and requests-per-minute settings are removed, and
  tool permissions are now configured per workspace.

## [1.5.1](https://github.com/sdv43/pilot43/compare/v1.5.0...v1.5.1) (2026-10-02)

### Bug Fixes

- stabilize chat generation and tool execution ([94fe053](https://github.com/sdv43/pilot43/commit/94fe0536aa7960c011442d82cbce13c1de82248f))

# [1.5.0](https://github.com/sdv43/pilot43/compare/v1.4.1...v1.5.0) (2026-09-24)

### Bug Fixes

- enhance ui ([52df127](https://github.com/sdv43/pilot43/commit/52df127139347f9bb2790a9f88b3306dfd95db98))

### Features

- add support for reading MCP resources ([3b7605d](https://github.com/sdv43/pilot43/commit/3b7605df2944b0332d4a70eb65c98e89f0f4bc15))
- allow users to select reasoning effort ([573c6ad](https://github.com/sdv43/pilot43/commit/573c6ad0d5024a9fd577441685af50759a92060b))
- compact message editor controls ([9e60dc8](https://github.com/sdv43/pilot43/commit/9e60dc89072f9d692a5d93af2fc32590c7848a17))
- enhance chat tool call details ([b460b36](https://github.com/sdv43/pilot43/commit/b460b36e91c55ab3383efc1a1f500daf1b34ef1b))
- implement model selector state persistence ([6902750](https://github.com/sdv43/pilot43/commit/6902750bea304d51508ba414dec63d0b5e197dce))
- update light theme color palette ([3a1c0be](https://github.com/sdv43/pilot43/commit/3a1c0be1d4d370cdeec74bc9529666e19b34a00b))

## [1.4.1](https://github.com/sdv43/pilot43/compare/v1.4.0...v1.4.1) (2026-09-21)

### Bug Fixes

- excessive left padding in MCP editor ([a6b8201](https://github.com/sdv43/pilot43/commit/a6b82012c41fdafa281aac0eedb448e0d0a59c5f))

# [1.4.0](https://github.com/sdv43/pilot43/compare/v1.3.0...v1.4.0) (2026-09-15)

### Bug Fixes

- attachments do not wrap to a new line ([b65ef1e](https://github.com/sdv43/pilot43/commit/b65ef1e5312fc28c1cc871ba7e4a1e2baf88b659))
- todo items overflow available screen space ([029a818](https://github.com/sdv43/pilot43/commit/029a818a1cb8a7f77375b98c87e2dbc9728a53d5))

### Features

- add alert icon for disabled options ([f78cc43](https://github.com/sdv43/pilot43/commit/f78cc434e50ef7c0927aa7394d0ec5c4513b8a36))
- make chat list more compact ([a78e9ed](https://github.com/sdv43/pilot43/commit/a78e9edd7cebe668388ba9e3bba61a8999e86722))
- show meta at the bottom of all assistant messages ([64b1e9e](https://github.com/sdv43/pilot43/commit/64b1e9e9c3500dcd1fbd3b4e2590b0ab5ec56c5b))

# [1.3.0](https://github.com/sdv43/pilot43/compare/v1.2.0...v1.3.0) (2026-09-05)

### Bug Fixes

- improve token estimation logic ([e69f137](https://github.com/sdv43/pilot43/commit/e69f13725546005b4f3d5f9039becf39662c9638))

### Features

- implement generate_file tool for file creation ([0deb9eb](https://github.com/sdv43/pilot43/commit/0deb9eb4e23e8408553d9b2be7ee80693558557b))

# [1.2.0](https://github.com/sdv43/pilot43/compare/v1.1.0...v1.2.0) (2026-08-22)

### Features

- display validation errors in MCP editor ([cb4efd0](https://github.com/sdv43/pilot43/commit/cb4efd0d7dbc75273552b66b88d46cedbd402870))
- groups in the models selector can now be collapsed ([648ff4c](https://github.com/sdv43/pilot43/commit/648ff4cbc3af9d113c99821a4a558cc878c452df))
- implement chat message editing ([8ce59e9](https://github.com/sdv43/pilot43/commit/8ce59e9ea95c46c833f5d49a37c384fc7c79959c))
- implement undo/redo in message editor ([88c52fd](https://github.com/sdv43/pilot43/commit/88c52fd06e42de926f54753ca8239a1daf4fc9b5))

# [1.1.0](https://github.com/sdv43/pilot43/compare/v1.0.4...v1.1.0) (2026-08-19)

### Bug Fixes

- cursor positioning bug with large text in message editor ([f828ec0](https://github.com/sdv43/pilot43/commit/f828ec07a0a0da976dd06aea3666c9a0aba725e9))
- improve styles ([617f781](https://github.com/sdv43/pilot43/commit/617f781287549600e57fa60344710d91c125ab58))
- links not opening on click ([5cf7062](https://github.com/sdv43/pilot43/commit/5cf7062658ecbb6708daf1fc091928ff04e35f81))

### Features

- new json editor was implemented ([50c7757](https://github.com/sdv43/pilot43/commit/50c7757fcc2361213381884a612a909fa33e8048))

## [1.0.4](https://github.com/sdv43/pilot43/compare/v1.0.3...v1.0.4) (2026-08-13)

### Bug Fixes

- version not updating in zip archive ([0777633](https://github.com/sdv43/pilot43/commit/07776332873026dd3f80c6f400967adc73c015c0))

## [1.0.3](https://github.com/sdv43/pilot43/compare/v1.0.2...v1.0.3) (2026-08-13)

### Bug Fixes

- add loading state to Chat component with Loader and message ([0cc7620](https://github.com/sdv43/pilot43/commit/0cc7620fb1bd69ddb737819c4e15ca7f16914ce8))

## [1.0.2](https://github.com/sdv43/pilot43/compare/v1.0.1...v1.0.2) (2026-08-13)

### Bug Fixes

- update package name ([59868f5](https://github.com/sdv43/pilot43/commit/59868f5cbb1b2501d41fb04d96403b631d1b4af4))

## [1.0.1](https://github.com/sdv43/pilot43/compare/v1.0.0...v1.0.1) (2026-08-12)

### Bug Fixes

- prevent multiple context menus from opening simultaneously; visual improvements ([b246fc7](https://github.com/sdv43/pilot43/commit/b246fc729f1909cd1fb7d3d8b8049e0d7eeac41f))

# 1.0.0 (2026-08-12)

### Features

- add OpenRouter provider type, refactor code ([1260b9d](https://github.com/sdv43/pilot43/commit/1260b9d11a6e02fa92dddab35ccd650f3e31ec08))
