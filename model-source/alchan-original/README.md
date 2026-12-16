# アルちゃん新作・上半身の生成ソース

左の青髪ポートレートを基準に、新しく制作した顔、髪、グレーのハイネックから続く上半身、手、表情、骨格のソースです。現在は制作中の上半身です。脚、靴、全身モーションを含む完成モデルではありません。

標準の原画は [assets/alchan-standard-left.webp](../../assets/alchan-standard-left.webp)、公開用の圧縮GLBは [assets/alchan-original-presenter.glb.gz](../../assets/alchan-original-presenter.glb.gz) にあります。提供VRM/VROIDやポンコツ１・２の形状、テクスチャ、設定値を読み込む処理はありません。

## ファイルの役割

| ファイル | 内容 |
| --- | --- |
| `assemble.py` | 顔、髪、身体、表情を組み立て、画像とGLBを生成 |
| `face.py`, `face_surface.py`, `face-cage.json` | 顔の連続面、白目、瞳、まぶた、眉、口、耳 |
| `face_expressions.py` | 左右のまばたきと口の開きのモーフターゲット |
| `generate_face_cage.py` | 顔の制御面JSONを再生成する任意の工程 |
| `hair.py`, `hair_panels.py` | 実頭部へ合わせた丸いボブと薄い髪の曲面 |
| `body.py` | 接続したニットの上半身、手、41骨と重み |
| `materials.py` | 肌の色と新しく生成した髪アトラスの割当 |
| `lookdev.py` | Blender上の形状確認用のイラスト調描画 |
| `textures/hair-atlas-blue-v3.png` | 新規の灰青の毛流れテクスチャ |
| `FACE_NOTES.md`, `HAIR_NOTES.md`, `BODY_NOTES.md` | 制作判断、確認した点、未完成部分 |

JavaScriptの表示材質と動作処理は [`src/originalAlchan/`](../../src/originalAlchan/) にあります。モデルの形状を変えずに、WebGLでの見え方とジェスチャーを調整できます。

## GLBの生成

Blender 4.3.2で生成と描画を確認しています。このディレクトリを作業場所にして実行します。

```sh
blender -b --factory-startup --python assemble.py -- \
  --presenter --views front oblique profile back \
  --size 800 --samples 32 --output render --export
```

`alchan-original-presenter.glb`、制作情報のJSON、Blender作業ファイル、確認画像が生成されます。リポジトリには重複したBlender作業ファイルや生成HTMLをこのディレクトリへ置いていません。

更新したGLBを使う場合は、リポジトリ直下の `assets/alchan-original-presenter.glb` へコピーし、直下で `npm run build` を実行します。ビルドがgzipを作り、単独スタジオHTMLと新作APIを再生成します。形状や画質の変換はせず、展開すると元のGLBと一致します。生のGLBはローカルの編集用ファイルとしてGitから除外しています。生のGLBがない場合も、収録済みgzipからWeb版を再ビルドできます。

`face-cage.json` は収録済みです。JSON自体を作り直すときだけ、NumPy、SciPy、triangleがあるPython環境で `generate_face_cage.py` を実行します。通常のBlenderでの再組立とWeb版のビルドに、この再生成工程は必要ありません。

## 座標とリグ

Blenderでは+Xが本人の左、前が-Y、上が+Zです。GLBではYが上、Zが前です。骨名、休止姿勢、頭の回転中心、指を曲げる軸は [BODY_NOTES.md](BODY_NOTES.md) に記録しています。

表情は `blink_L`、`blink_R`、`mouth_A` の3チャンネルです。指は `thumb/index/middle/ring/little` の各01・02・03、左右を持ちます。極端な姿勢まで完成したスキニングではなく、動画に使うジェスチャーと画角で確認しながら調整します。

制作記録中の反復画像名は、各工程で確認した作業用レンダーを指します。全ての反復画像はこのディレクトリには収録していません。最新の形状は公開GLBとスタジオで確認でき、同じソースから確認画像を再生成できます。顔単体の記録にある身体・骨格の未完成事項については、後続工程の `BODY_NOTES.md` も参照してください。
