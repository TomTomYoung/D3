# アルちゃんの新作と保存版

**[アルちゃん 新作スタジオを開く](https://tomtomyoung.github.io/D3/alchan-original.html)**

ユーザーが指定した左の青髪ポートレートを基準に、新しく作っている3Dモデルです。短い丸いボブ、薄く重なる前髪、青緑の瞳、穏やかな顔、グレーのハイネックを制作しています。現在は顔・髪・手を含む上半身の制作段階です。全身の完成版ではありません。

最初のD3実装は、ユーザーが命名した **ポンコツ１** として保存しています。D3本体の「ポンコツ１＋」と従来のシーンはこの保存版を使います。

| 版 | 開く場所 | 説明・API |
| --- | --- | --- |
| 新作・制作中の上半身 | [新作スタジオ](https://tomtomyoung.github.io/D3/alchan-original.html) | このページ、`alchan-original-model.js` |
| ポンコツ１・最初のD3モデルの保存版 | [保存版の見本シーン](https://tomtomyoung.github.io/D3/?example=alchan) | [保存版の記録](alchan-ponkotsu-1.md)、`alchan-model.js` |

## スタジオの操作

顔と上半身の表示を切り替え、正面・斜め・横・後ろから形を確認できます。ドラッグで回転、ホイールで拡大・縮小します。「動き」では自然な立ち姿、説明、指し示し、手振りを確認できます。再生位置を動かすと、同じ時刻の姿勢を再現できます。

左右のまばたきと口の開きは、それぞれのスライダーでも調整できます。左右はアルちゃん本人の向きです。PNGは現在の画面を透明背景で保存します。GLBは内蔵データを展開し、元と同じモデルを保存します。配布時のgzip圧縮は形状、動作、画質を変更しません。GLBの保存には現在の操作をアニメーションクリップに焼き込む処理はありません。

`alchan-original.html` はモデル、テクスチャ、原画、表示コードを内蔵した単独HTMLです。保存したファイルをChromeやEdgeで直接開けます。使用時に外部CDNへアクセスする必要はありません。WebGL 2が必要です。

## 外見の基準と今回作った範囲

![標準として指定された左の原画](../assets/alchan-standard-left.webp)

原画は顔・髪・襟の基準です。原画の外に続く肩、胸、腰、腕、手は、動画で説明するために今回新しく設計した部分です。服はシンプルなグレーの長袖ニットにしています。提供されたVRM/VROIDの身体、白い服、袖、装飾、形状、テクスチャ、設定値を転用していません。

顔は目や口の開口部を持つ連続面で、表情は実メッシュのモーフターゲットです。髪は丸いボブの下地と薄い曲面の重なりを持ち、前髪の長さと流れを個別に作っています。服は襟から肩、胴、袖まで接続した面です。手は掌と5本の指を一体の皮膚面として作っています。

骨格は41骨です。胴、首、頭、上腕、前腕、手に加え、親指を含む各指に3つの関節を持ちます。脚、靴、歩行などの全身モーションはまだありません。髪の先や根元の細かさ、表情、極端なポーズの変形には引き続き調整が必要です。

## 動画・Web教材用の新API

`alchan-original-model.js` はThree.js、GLTFLoader、表示材質と新作の動作処理をまとめたES moduleです。モデルはgzipで圧縮した [assets/alchan-original-presenter.glb.gz](../assets/alchan-original-presenter.glb.gz) を読み込みます。ブラウザー標準の `DecompressionStream` で展開し、元のGLBとして扱います。単独HTMLとは異なり、APIからURLでモデルを読むページはHTTPで配信してください。自分で読み込んだ `ArrayBuffer` を渡すこともできます。

```js
import {
  THREE,
  loadOriginalAlchan,
  updateOriginalAlchan
} from './alchan-original-model.js';

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true
});
renderer.setSize(960, 960);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
camera.position.set(0, -0.8, 15);
camera.lookAt(0, -0.8, 0);
scene.add(new THREE.HemisphereLight(0xfff8f3, 0xdde6f3, 1.2));

const model = await loadOriginalAlchan(
  './assets/alchan-original-presenter.glb.gz'
);
scene.add(model.root);

renderer.setAnimationLoop(milliseconds => {
  updateOriginalAlchan(model, milliseconds / 1000, {
    gesture: 'explain',       // idle / explain / point / wave
    gestureAmount: 0.7,       // 0〜1
    speech: 0,               // 呼び出し側で用意した音量など、0〜1
    gazeX: 0,                // -1〜1
    gazeY: 0                 // -1〜1
  });
  renderer.render(scene, camera);
});
```

`loadOriginalAlchan(source, options)` の `source` はモデルのURLまたは `ArrayBuffer` です。gzipの先頭バイトを判定するため、圧縮済みのURL・バッファと、通常のGLB URL・バッファのどちらも受け取れます。既定ではイラスト調の材質を使い、`blink_L`、`blink_R`、`mouth_A` の3つの表情があることを確認します。返されるモデルには `root`、`bones`、`face`、`setFacePose()`、`update()`、`reset()`、`dispose()` があります。

`updateOriginalAlchan(model, seconds, controls)` は時刻と操作値から姿勢を更新します。`speech` は0〜1の数値を呼び出し側が用意します。音声合成やマイク入力は行いません。ナレーションの音量包絡を同じ時刻で渡すと口の動きに使用できます。`blink` を省略すると時刻に基づいてまばたきし、0で開眼、1で閉眼を指定できます。

固定した表情を使う場合は、姿勢更新の後に次のように指定します。

```js
updateOriginalAlchan(model, seconds, {gesture: 'idle', blink: 0});
model.setFacePose({blink_L: 1, blink_R: 0, mouth_A: 0.25});
```

GLBではYが上、Zが前です。新作の制作寸法をそのまま使用しており、従来の保存版APIのcm単位と同一ではありません。終了時は描画ループを止め、シーンから `model.root` を除き、`model.dispose()` と `renderer.dispose()` を呼びます。

## ソースとビルド

新作の表示コードは `src/originalAlchan/`、モデルの生成ソースは [model-source/alchan-original](../model-source/alchan-original/README.md) にあります。表示処理と形状の生成を別々に再現できます。

```sh
npm ci
npm run build
```

`build.mjs` は従来のD3と保存版APIに加え、`alchan-original.html` と `alchan-original-model.js` を生成します。`assets/alchan-original-presenter.glb` がローカルにあれば、Node標準のzlibでgzipを再生成します。なければ収録済みの `.glb.gz` を使います。生のGLBはGitの追跡対象から外し、編集用の生成ファイルとして扱います。使用するJavaScript依存は既存のThree.jsとesbuildです。モデルの生成ソース、UV、灰青のアトラス、骨格と変形の記録も同じリポジトリに残しています。

## 公開用ページの確認

```sh
npm run alchan-original
```

この確認ではD3の新作スタジオへのリンクを開き、通信を止めたブラウザーで単独HTMLのモデルが読み込まれることを調べます。GLB保存ボタンから得たファイルが元の13,293,632 bytesとSHA-256で一致すること、圧縮済みURLと通常URLのどちらも読めることも確認します。Chromiumの場所を指定する場合は `CHROME_PATH` を使います。ブラウザー検証には、このプロジェクトに既にあるPlaywright Coreを使います。
