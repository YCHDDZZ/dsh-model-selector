# Model Selector Plugin Installation

## Prerequisites

- DSH 0.2.2-rc.5 or newer within 0.2.x (verified on 0.2.3-alpha.4)
- Node.js 22.19.0+ (for plugin development)

## Installation Methods

### Method 1: Manual Installation (Recommended)

1. Copy the entire `model-selector` directory to your workspace:
   ```
   <your-path>/model-selector
   ```

2. Add the plugin to your desktop profile's package.json:
   ```json
   {
     "dsh": {
       "profile": {
         "bundles": [
           "your_existing_bundles",
           "@local/model-selector"
         ]
       }
     }
   }
   ```

3. Restart DSH.

### Method 2: DSH Plugin Market (if available)

1. Open DSH Plugin Manager
2. Search for "Model Selector"
3. Install directly

## Usage

### Composer Seat Method

1. Open the message composer in the main chat.
2. Click the model badge (usually next to the input field).
3. The model picker will appear with two levels:
   - Root level: API providers (e.g., OpenAI, Anthropic, OpenRouter)
   - Drill down: Select a provider to see its models
4. Select a model to use in your prompt.

### Command Palette Method

1. Press `/` to open the command palette.
2. Type `provider` and select the command.
3. Choose a provider, then select a model from its catalog.

## Configuration

- The plugin uses the shared model catalog and selection flow as the host implementation.
- No additional configuration is needed — works with all DSH profiles.
- All UI strings are localized via `locale/en.json` and `locale/zh.json`.