# AI 衣物擷取：模型與來源

目前是公開原始碼的穿搭研究／評估示範。模型在使用者瀏覽器的 Web Worker 中執行，不使用後端推論，也不會將照片上傳到模型供應商。首次使用需要下載模型和 WASM 執行檔；網路與裝置速度會影響等待時間，90 秒逾時可重試。

- 真人商品照：[Xenova/segformer_b2_clothes](https://huggingface.co/Xenova/segformer_b2_clothes)，固定 revision `cb6ac44e641faa309f29561c1afe08d87ef52631`，q8 ONNX 約 29 MB。只合併所選衣物類別，不包含背景、臉、頭髮、手臂或腿等類別。原模型：[mattmdjaga/segformer_b2_clothes](https://huggingface.co/mattmdjaga/segformer_b2_clothes)。其作者指定 NVIDIA SegFormer 授權，限非商用研究／評估；完整授權見 [SEGFORMER-LICENSE.txt](SEGFORMER-LICENSE.txt)。
- 原頁單品平拍照：[onnx-community/ISNet-ONNX](https://huggingface.co/onnx-community/ISNet-ONNX)，固定 revision `3fe6e3db3e32c69aadde61fe388ddb1a0574440c`，q8 ONNX 約 44 MB，AGPL-3.0。模型未修改，來源和下載檔在上列公開模型儲存庫；上游訓練／模型程式：[xuebinqin/DIS](https://github.com/xuebinqin/DIS)。完整授權見 [ISNET-AGPL-3.0.txt](ISNET-AGPL-3.0.txt)。鞋類額外清理封閉遮罩孔洞與零碎雜點，保留原圖 RGB。
- 推論程式：[Hugging Face Transformers.js](https://github.com/huggingface/transformers.js)，版本 3.7.2，Apache-2.0。透過 jsDelivr 下載，模型透過 Hugging Face 下載；外部服務會收到一般模型下載請求，不會收到處理照片。
- 本站整合原始碼：[my-website](https://github.com/austenjuan2222/my-website)，`lab/garment-ai.js`、`lab/garment-ai.worker.js`、`lab/garment-ai-core.js`、`lab/garment-ai-ui.js`、`lab/garment-mask-cleanup.js`。

前景去背只適用於已是單品的照片，不能當成真人照衣物分割。真人遮住的衣料不會補齊；折疊、坐姿、斜拍鞋、透明材質或陰影可能需要修邊。此功能不生成真實試穿、不估尺寸，也不保證任意照片都能完整擷取。使用結果前必須看預覽。WEAR 商品與照片權利屬其原作者／品牌。
