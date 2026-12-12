<!-- {"title": "Ask about any part of an answer", "description": "Follow a question from the words that prompted it, without losing the original context.", "group": 1, "keywords": "selection explain ask toolbar 選字 選取文字 解釋 提問", "related": ["own-model", "cards", "troubleshooting"]} -->

## Before you select

The card must contain saved text. Leave the editor before selecting: selections inside the editor use editing actions, not the explanation toolbar. Keep the selection within a single card.

## Select a phrase

1. Drag across words in the card’s rendered content. On touch screens, long-press and adjust the selection handles.
2. Wait for the selected-text toolbar to appear.
3. Choose **Explain**, **Ask**, **Add card**, or **Copy**.

![Selected text and its explanation toolbar on the canvas](/docs-images/text-selection.png)

## Explain or ask

**Explain** uses the selected text as the starting point for a new explanation. **Ask** lets you ask something specific about it, such as “Can you give a concrete example?”

With a browser model, write and send the question in the composer. In ChatGPT or Claude, follow the host prompt and continue the question in the conversation. Preparing a question does not mean the model has already answered it.

## Read the result

The new card keeps its relationship to the source card. Read the answer, then select another phrase to branch again. If generation fails, check the displayed error before retrying.

A pending card appears immediately when you choose Explain. As an answer streams in, its width follows the model’s compact (280px), standard (380px), or wide (520px) hint. The card grows into nearby free space while keeping its margin from other cards; if growth below is blocked, it can use space above. Other cards stay in place. When local space is insufficient, the answer scrolls inside the card. Completion and reload keep the resulting rectangle without another automatic placement.

## If the toolbar does not appear

Save and leave the editor, select non-empty text inside one card, and try again. Escape dismisses the toolbar. If AI is not configured, Explain and Ask open the model setup hint instead of generating an answer.
