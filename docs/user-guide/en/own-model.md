<!-- {"title": "Use your own model", "description": "Connect a model provider directly from your browser.", "group": 2, "keywords": "API key token endpoint CORS provider LLM 金鑰 密鑰 模型", "related": ["explain-and-ask", "troubleshooting"]} -->

## Open model settings

Choose **Your own LLM** in the canvas setup hint. You can also open the canvas menu (⋯), choose **Settings**, and find the LLM settings section.

## Configure the provider

1. Choose a provider supported by the settings panel.
2. Set the endpoint when required by your provider or gateway.
3. Enter the API key if the provider requires one.
4. Choose or enter a model, then save the settings.

Model listing depends on the provider. If a list cannot be loaded, inspect the error and enter a supported model manually when available.

## Try an explanation

Save and leave any card editor, select a phrase, and choose **Explain**. Saving configuration confirms that the settings were stored; a successful answer confirms that the model can be reached.

## Where requests and keys go

Requests run directly from this browser to your configured endpoint. The endpoint must allow browser cross-origin requests (CORS). Your API key is stored in this browser’s model configuration and is excluded from canvas snapshots.

> Configure the model separately in another browser. Exporting a canvas does not export its provider credentials.

## Run the Public version locally

To keep canvas data on your device, run the [open-source Public version from GitHub](https://github.com/zylen-det/Infinity-Explainer-public). Its standalone app saves canvas contents and settings in local browser storage, with JSON export and import for backup or transfer.

The Public version uses your own model and does not include ChatGPT or Claude chatbot connections. Model requests still go to the endpoint you configure; choose a locally running model server if you also want inference to stay on your machine.

## When using a connected conversation

A canvas embedded in ChatGPT or Claude can use its host model. Follow that conversation’s flow instead of adding a second browser-model key.
