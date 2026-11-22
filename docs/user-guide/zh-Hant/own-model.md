<!-- {"title": "使用自己的模型", "description": "從瀏覽器直接連接模型服務。", "group": 2, "keywords": "API key token endpoint CORS provider LLM 金鑰 密鑰 模型", "related": ["explain-and-ask", "troubleshooting"]} -->

## 開啟模型設定

在畫布設定提示中選擇「Your own LLM」。也可以開啟畫布選單（⋯），點選「設定」，找到 LLM 設定區塊。

## 設定服務

1. 選擇設定面板支援的 Provider。
2. 依服務或閘道要求填寫 Endpoint。
3. 若服務需要憑證，輸入 API Key。
4. 選擇或輸入模型，儲存設定。

能否列出模型取決於 Provider。清單讀取失敗時，先查看錯誤，並在可手動輸入時填入服務支援的模型名稱。

## 試一次解釋

儲存並離開卡片編輯器，選取一段文字，再點選「解釋」。儲存設定表示設定已保留；成功取得回答，才表示模型能夠連通。

## 請求與金鑰存在哪裡

請求由目前瀏覽器直接送往你設定的 Endpoint。服務須允許瀏覽器跨來源請求（CORS）。API Key 儲存在此瀏覽器的模型設定中，不會包含在畫布快照內。

> 換瀏覽器後需另行設定模型。匯出畫布不會一併匯出模型憑證。

## 在本機使用 Public 版

若想把畫布資料留在自己的裝置，可以從 [GitHub 取得開源 Public 版](https://github.com/zylen-det/Infinity-Explainer-public)，在本機執行。獨立應用將畫布內容與設定儲存在本機瀏覽器，可透過 JSON 匯出與匯入來備份或搬移。

Public 版使用自己的模型，不提供 ChatGPT 或 Claude 的 Chatbot 連接。模型請求仍會送到你設定的 Endpoint；若也希望推論留在本機，請使用本機執行的模型服務。

## 使用已連接的對話時

ChatGPT 或 Claude 內嵌的畫布可以使用宿主模型。依該對話流程操作，不需要再設定另一組瀏覽器模型金鑰。
