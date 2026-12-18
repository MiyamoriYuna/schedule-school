
// ========================================
// 時間割OCR
// 表の自動検出・傾き補正・35マスの読み取り
// ========================================

// ========================================
// 1. OCRエンジン
// ========================================

let timetableOcrWorker = null;
let timetableOcrWorkerPromise = null;

async function loadTesseract() {
  if (window.Tesseract) return;

  await new Promise((resolve, reject) => {
    const script = document.createElement("script");

    script.src =
      "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";

    script.onload = resolve;
    script.onerror = () =>
      reject(new Error("OCRエンジンを読み込めませんでした。"));

    document.head.appendChild(script);
  });
}

async function getTesseractWorker(statusElement) {
  if (timetableOcrWorker) return timetableOcrWorker;

  if (!timetableOcrWorkerPromise) {
    timetableOcrWorkerPromise = (async () => {
      await loadTesseract();

      const worker = await Tesseract.createWorker("jpn+eng", 1, {
        logger: message => {
          if (!statusElement) return;

          if (message.status === "recognizing text") {
            statusElement.textContent =
              `文字を読み取っています... ${Math.round(
                message.progress * 100
              )}%`;
          } else if (
            message.status === "loading language traineddata"
          ) {
            statusElement.textContent =
              "日本語・英数字のデータを準備しています...";
          }
        }
      });

      await worker.setParameters({
        tessedit_pageseg_mode: "7",
        preserve_interword_spaces: "1"
      });

      return worker;
    })().catch(error => {
      timetableOcrWorkerPromise = null;
      throw error;
    });
  }

  timetableOcrWorker = await timetableOcrWorkerPromise;
  return timetableOcrWorker;
}


// ========================================
// 2. OpenCV.jsの読み込み
// ========================================

let timetableOpenCvPromise = null;

async function loadOpenCv() {
  if (window.cv && window.cv.Mat) {
    return window.cv;
  }

  if (!timetableOpenCvPromise) {
    timetableOpenCvPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");

      script.src =
        "https://docs.opencv.org/4.13.0/opencv.js";

      const timeout = setTimeout(() => {
        script.remove();

        reject(
          new Error(
            "画像処理エンジンの準備に時間がかかっています。ページを再読み込みして、もう一度試してください。"
          )
        );
      }, 30000);

      script.onload = () => {
        const startTime = Date.now();

        const checkReady = () => {
          if (window.cv && window.cv.Mat) {
            clearTimeout(timeout);
            resolve(window.cv);
            return;
          }

          if (Date.now() - startTime > 30000) {
            clearTimeout(timeout);

            reject(
              new Error(
                "画像処理エンジンを初期化できませんでした。"
              )
            );

            return;
          }

          setTimeout(checkReady, 100);
        };

        checkReady();
      };

      script.onerror = () => {
        clearTimeout(timeout);
        script.remove();

        reject(
          new Error(
            "画像処理エンジンを読み込めませんでした。通信環境または読み込み先を確認してください。"
          )
        );
      };

      document.head.appendChild(script);
    }).catch(error => {
      timetableOpenCvPromise = null;
      throw error;
    });
  }

  return timetableOpenCvPromise;
}


// ========================================
// 3. 表の四隅を検出
// ========================================

function orderTableCorners(points) {
  const sorted = [...points].sort((a, b) => a.y - b.y);

  const top = sorted.slice(0, 2).sort((a, b) => a.x - b.x);
  const bottom = sorted.slice(2, 4).sort((a, b) => a.x - b.x);

  return [
    top[0],       // 左上
    top[1],       // 右上
    bottom[1],    // 右下
    bottom[0]     // 左下
  ];
}

function findTimetableCorners(cv, sourceCanvas) {
  const src = cv.imread(sourceCanvas);

  const gray = new cv.Mat();
  const blurred = new cv.Mat();
  const edges = new cv.Mat();

  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();

  try {
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);

    cv.Canny(blurred, edges, 45, 130);

    const kernel = cv.getStructuringElement(
      cv.MORPH_RECT,
      new cv.Size(5, 5)
    );

    cv.morphologyEx(
      edges,
      edges,
      cv.MORPH_CLOSE,
      kernel
    );

    cv.findContours(
      edges,
      contours,
      hierarchy,
      cv.RETR_LIST,
      cv.CHAIN_APPROX_SIMPLE
    );

    let bestCorners = null;
    let bestArea = 0;

    const imageArea = src.cols * src.rows;

    for (let i = 0; i < contours.size(); i++) {
      const contour = contours.get(i);
      const perimeter = cv.arcLength(contour, true);

      const approx = new cv.Mat();

      cv.approxPolyDP(
        contour,
        approx,
        perimeter * 0.025,
        true
      );

      if (approx.rows === 4 && cv.isContourConvex(approx)) {
        const area = Math.abs(cv.contourArea(approx));

        const rect = cv.boundingRect(approx);
        const ratio = rect.width / rect.height;

        if (
          area > imageArea * 0.12 &&
          area > bestArea &&
          ratio > 1.4 &&
          ratio < 3.2
        ) {
          const points = [];

          for (let j = 0; j < 4; j++) {
            points.push({
              x: approx.intAt(j, 0),
              y: approx.intAt(j, 1)
            });
          }

          bestCorners = orderTableCorners(points);
          bestArea = area;
        }
      }

      approx.delete();
      contour.delete();
    }

    kernel.delete();

    if (!bestCorners) {
      throw new Error(
        "時間割の外枠を検出できませんでした。表全体が写るように撮影してください。"
      );
    }

    return bestCorners;

  } finally {
    src.delete();
    gray.delete();
    blurred.delete();
    edges.delete();
    contours.delete();
    hierarchy.delete();
  }
}

// ========================================
// 4. 表を正面から見た形に補正
// ========================================

function correctTimetablePerspective(cv, sourceCanvas) {
  const corners = findTimetableCorners(cv, sourceCanvas);

  const outputWidth = 1800;
  const outputHeight = 840;

  const src = cv.imread(sourceCanvas);
  const dst = new cv.Mat();

  const sourcePoints = cv.matFromArray(
    4,
    1,
    cv.CV_32FC2,
    corners.flatMap(point => [point.x, point.y])
  );

  const destinationPoints = cv.matFromArray(
    4,
    1,
    cv.CV_32FC2,
    [
      0, 0,
      outputWidth, 0,
      outputWidth, outputHeight,
      0, outputHeight
    ]
  );

  const transform = cv.getPerspectiveTransform(
    sourcePoints,
    destinationPoints
  );

  try {
    cv.warpPerspective(
      src,
      dst,
      transform,
      new cv.Size(outputWidth, outputHeight),
      cv.INTER_CUBIC,
      cv.BORDER_CONSTANT,
      new cv.Scalar(255, 255, 255, 255)
    );

    const corrected = document.createElement("canvas");

    corrected.width = outputWidth;
    corrected.height = outputHeight;

    cv.imshow(corrected, dst);

    return corrected;

  } finally {
    src.delete();
    dst.delete();
    sourcePoints.delete();
    destinationPoints.delete();
    transform.delete();
  }
}

// ========================================
// 5. 1マス分の画像を加工
// ========================================

function makeTimetableCellCanvas(
  source,
  x1,
  y1,
  x2,
  y2,
  mode = "normal"
) {
  const width = x2 - x1;
  const height = y2 - y1;

  // 罫線が入らないように少し内側を切り取る
  const padX = Math.round(width * 0.045);
  const padY = Math.round(height * 0.10);

  const left = x1 + padX;
  const top = y1 + padY;

  const cropWidth = width - padX * 2;
  const cropHeight = height - padY * 2;

  const scale = 4;

  const canvas = document.createElement("canvas");

  canvas.width = Math.round(cropWidth * scale);
  canvas.height = Math.round(cropHeight * scale);

  const context = canvas.getContext(
    "2d",
    { willReadFrequently: true }
  );

  context.drawImage(
    source,
    left,
    top,
    cropWidth,
    cropHeight,
    0,
    0,
    canvas.width,
    canvas.height
  );

  const imageData = context.getImageData(
    0,
    0,
    canvas.width,
    canvas.height
  );

  const data = imageData.data;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    // グレースケール化
    let gray =
      0.299 * r +
      0.587 * g +
      0.114 * b;

    if (mode === "contrast") {
      gray = Math.max(
        0,
        Math.min(255, (gray - 145) * 1.8 + 145)
      );
    }

    if (mode === "threshold") {
      gray = gray < 175 ? 0 : 255;
    }

    data[i] = gray;
    data[i + 1] = gray;
    data[i + 2] = gray;
    data[i + 3] = 255;
  }

  context.putImageData(imageData, 0, 0);

  return canvas;
}

// ========================================
// 6. 空欄判定
// ========================================

function isTimetableCellBlank(canvas) {
  const context = canvas.getContext(
    "2d",
    { willReadFrequently: true }
  );

  const imageData = context.getImageData(
    0,
    0,
    canvas.width,
    canvas.height
  );

  const data = imageData.data;

  let darkPixels = 0;
  let totalPixels = 0;

  for (let i = 0; i < data.length; i += 4) {
    const brightness =
      (data[i] + data[i + 1] + data[i + 2]) / 3;

    totalPixels++;

    if (brightness < 110) {
      darkPixels++;
    }
  }

  return darkPixels / Math.max(1, totalPixels) < 0.008;
}

// ========================================
// 7. OCR文字列の正規化
// ========================================

function normalizeOcrSubjectName(value) {
  return String(value || "")
    .normalize("NFKC")
    .replace(/[Ⅰⅰ]/g, "1")
    .replace(/[Ⅱⅱ]/g, "2")
    .replace(/[Ⅲⅲ]/g, "3")
    .replace(/[Ⅳⅳ]/g, "4")
    .replace(/[αΑ]/g, "α")
    .replace(/[βΒ]/g, "β")
    .replace(/[γΓ]/g, "γ")
    .replace(/[\s　]/g, "")
    .replace(/[‐-‒–—ー]/g, "")
    .replace(/[()（）「」『』【】]/g, "")
    .toLowerCase();
}

// ========================================
// 8. 文字列の編集距離
// ========================================

function getEditDistance(a, b) {
  const matrix = Array.from(
    { length: a.length + 1 },
    () => Array(b.length + 1).fill(0)
  );

  for (let i = 0; i <= a.length; i++) {
    matrix[i][0] = i;
  }

  for (let j = 0; j <= b.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;

      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }

  return matrix[a.length][b.length];
}

// ========================================
// 9. 科目名との類似度
// ========================================

function calculateSubjectSimilarity(ocrText, subjectName) {
  const a = normalizeOcrSubjectName(ocrText);
  const b = normalizeOcrSubjectName(subjectName);

  if (!a || !b) return 0;
  if (a === b) return 1;

  const distance = getEditDistance(a, b);

  return Math.max(
    0,
    1 - distance / Math.max(a.length, b.length)
  );
}

function findSubjectCandidates(ocrText) {
  const candidates = availableSubjects.map(subject => {
    const names = [
      subject.name,
      subject.officialName,
      ...(Array.isArray(subject.aliases)
        ? subject.aliases
        : [])
    ].filter(Boolean);

    const similarity = Math.max(
      ...names.map(name =>
        calculateSubjectSimilarity(ocrText, name)
      ),
      0
    );

    return { subject, similarity };
  });

  return candidates
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 3);
}

function judgeOcrSubject(ocrText) {
  const candidates = findSubjectCandidates(ocrText);

  const best = candidates[0];
  const second = candidates[1];

  if (!best) {
    return {
      confident: false,
      best: null,
      candidates
    };
  }

  const difference =
    best.similarity - (second ? second.similarity : 0);

  const normalized = normalizeOcrSubjectName(ocrText);

  const confident =
    normalized.length >= 2 &&
    best.similarity >= 0.82 &&
    (
      best.similarity === 1 ||
      difference >= 0.12
    );

  return {
    confident,
    best,
    candidates
  };
}

// ========================================
// 10. 複数のOCR結果を比較
// ========================================

function selectBestOcrResult(results) {
  const cleaned = results
    .map(text =>
      String(text || "")
        .replace(/[\r\n]+/g, " ")
        .replace(/[|｜]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter(Boolean);

  if (cleaned.length === 0) return "";

  const scored = cleaned.map((text, index) => {
    const judgment = judgeOcrSubject(text);

    return {
      text,
      index,
      similarity: judgment.best
        ? judgment.best.similarity
        : 0
    };
  });

  scored.sort((a, b) => {
    if (b.similarity !== a.similarity) {
      return b.similarity - a.similarity;
    }

    return a.index - b.index;
  });

  return scored[0].text;
}

// ========================================
// 11. OCR結果を時間割に反映
// ========================================

function applyTimetableOcrResult() {
  const resultText =
    document.getElementById("timetableOcrText");

  const message =
    document.getElementById("timetableOcrApplyMessage");

  if (!resultText) return;

  const dayMap = {
    月: "monday",
    火: "tuesday",
    水: "wednesday",
    木: "thursday",
    金: "friday"
  };

  let applied = 0;
  let unmatched = 0;

  resultText.value.split("\n").forEach(line => {
    const match = line.match(
      /^【([月火水木金])・([1-7])限】\s*(.*)$/
    );

    if (!match) return;

    const [, dayName, periodText, rawSubject] = match;
    const text = rawSubject.trim();

    if (
      !text ||
      text === "（空欄）" ||
      text === "(空欄)"
    ) {
      return;
    }

    const judgment = judgeOcrSubject(text);

    if (!judgment.confident) {
      unmatched++;
      return;
    }

    const selector =
      `.timetable-select[data-day="${dayMap[dayName]}"][data-period="${Number(periodText)}"]`;

    const select = document.querySelector(selector);

    if (select) {
      select.value = String(judgment.best.subject.id);

      if (select.value) {
        applied++;
      } else {
        unmatched++;
      }
    }
  });

  if (message) {
    message.textContent =
      `自動入力：${applied}マス。確認が必要：${unmatched}マス。入力結果を確認してから保存してください。`;
  }
}

// ========================================
// 12. OCR結果反映ボタン
// ========================================

function setupTimetableOcrApplyButton() {
  const button =
    document.getElementById("applyTimetableOcrButton");

  if (!button) return;

  button.addEventListener(
    "click",
    applyTimetableOcrResult
  );
}

// ========================================
// 13. 切り出し画像の確認表示
// ========================================

function removeTimetableOcrDebug() {
  const oldGrid =
    document.getElementById("timetableOcrDebugGrid");

  if (oldGrid) oldGrid.remove();
}

function showTimetableOcrDebug(cells) {
  removeTimetableOcrDebug();

  const resultArea =
    document.getElementById("timetableOcrResult");

  if (!resultArea) return;

  const wrapper = document.createElement("section");
  wrapper.id = "timetableOcrDebugGrid";
  wrapper.style.marginTop = "20px";

  const heading = document.createElement("h3");
  heading.textContent = "OCRで切り出した画像（35マス）";

  const description = document.createElement("p");
  description.textContent =
    "各マスの画像と認識結果を確認してください。";

  const grid = document.createElement("div");

  grid.style.display = "grid";
  grid.style.gridTemplateColumns =
    "repeat(auto-fit, minmax(130px, 1fr))";
  grid.style.gap = "10px";

  cells.forEach(cell => {
    const card = document.createElement("div");

    card.style.border = "1px solid #ccc";
    card.style.borderRadius = "8px";
    card.style.padding = "6px";
    card.style.background = "#fff";

    const label = document.createElement("p");
    label.textContent =
      `${cell.dayName}曜日・${cell.period}限`;
    label.style.fontWeight = "bold";
    label.style.margin = "2px 0 6px";

    const image = document.createElement("img");
    image.src = cell.imageUrl;
    image.alt =
      `${cell.dayName}曜日 ${cell.period}限の画像`;

    image.style.width = "100%";
    image.style.height = "75px";
    image.style.objectFit = "contain";
    image.style.background = "#f5f5f5";

    const recognized = document.createElement("p");
    recognized.textContent =
      `OCR：${cell.text || "（空欄）"}`;
    recognized.style.fontSize = "12px";
    recognized.style.overflowWrap = "anywhere";

    card.appendChild(label);
    card.appendChild(image);
    card.appendChild(recognized);

    grid.appendChild(card);
  });

  wrapper.appendChild(heading);
  wrapper.appendChild(description);
  wrapper.appendChild(grid);

  resultArea.appendChild(wrapper);
}

// ========================================
// 14. 時間割写真を読み取る
// ========================================

async function readTimetablePhoto() {
  const photoInput =
    document.getElementById("timetablePhoto");

  const status =
    document.getElementById("timetableOcrStatus");

  const resultArea =
    document.getElementById("timetableOcrResult");

  const resultText =
    document.getElementById("timetableOcrText");

  const readButton =
    document.getElementById("readTimetablePhotoButton");

  const file = photoInput?.files?.[0];

  if (!file) {
    alert("先に時間割の写真を選択してください。");
    return;
  }

  if (!status || !resultArea || !resultText || !readButton) {
    return;
  }

  readButton.disabled = true;
  resultArea.hidden = true;
  resultText.value = "";
  removeTimetableOcrDebug();

  let imageUrl = null;

  try {
    status.textContent = "画像処理エンジンを準備しています...";

    const cv = await loadOpenCv();

    status.textContent = "写真を開いています...";

    const image = new Image();
    imageUrl = URL.createObjectURL(file);

    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () =>
        reject(new Error("写真を開けませんでした。"));
      image.src = imageUrl;
    });

    const source = document.createElement("canvas");
    source.width = image.naturalWidth;
    source.height = image.naturalHeight;

    source.getContext("2d").drawImage(image, 0, 0);

    // 表の四隅を検出し、正面から見た形に補正
    status.textContent = "時間割の表を検出しています...";

    const corrected =
      correctTimetablePerspective(cv, source);

    // 補正後の画像を表示するための領域
    const correctedPreview =
      document.createElement("canvas");

    correctedPreview.width = corrected.width;
    correctedPreview.height = corrected.height;

    correctedPreview
      .getContext("2d")
      .drawImage(corrected, 0, 0);

    // OCRエンジンを準備
    const worker = await getTesseractWorker(status);

    const lines = [];
    const debugCells = [];

    const dayNames = ["月", "火", "水", "木", "金"];

    const tableWidth = corrected.width;
    const tableHeight = corrected.height;

    // 6列×8行の表として扱う
    const cellWidth = tableWidth / 6;
    const cellHeight = tableHeight / 8;

    let done = 0;
    const total = 35;

    // 上端の曜日行・左端の限数列を除く
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        const x1 = Math.round((col + 1) * cellWidth);
        const x2 = Math.round((col + 2) * cellWidth);

        const y1 = Math.round((row + 1) * cellHeight);
        const y2 = Math.round((row + 2) * cellHeight);

        const dayName = dayNames[col];
        const period = row + 1;

        const normalCrop = makeTimetableCellCanvas(
          corrected,
          x1,
          y1,
          x2,
          y2,
          "normal"
        );

        let recognizedText = "（空欄）";

        if (!isTimetableCellBlank(normalCrop)) {
          const results = [];

          for (const mode of [
            "normal",
            "contrast",
            "threshold"
          ]) {
            const crop = mode === "normal"
              ? normalCrop
              : makeTimetableCellCanvas(
                  corrected,
                  x1,
                  y1,
                  x2,
                  y2,
                  mode
                );

            const result = await worker.recognize(crop);

            const text = String(result.data.text || "")
              .replace(/[\r\n]+/g, " ")
              .replace(/[|｜]/g, " ")
              .replace(/\s+/g, " ")
              .trim();

            if (text) results.push(text);
          }

          recognizedText =
            selectBestOcrResult(results) || "（空欄）";
        }

        lines.push(
          `【${dayName}・${period}限】${recognizedText}`
        );

        debugCells.push({
          dayName,
          period,
          text: recognizedText,
          imageUrl: normalCrop.toDataURL("image/png")
        });

        done++;

        status.textContent =
          `時間割を読み取っています... ${done}/${total}マス`;
      }
    }

    resultText.value = lines.join("\n");
    resultArea.hidden = false;

    showTimetableOcrDebug(debugCells);

    status.textContent =
      "読み取りが完了しました。結果と切り出し画像を確認してください。";

  } catch (error) {
    console.error("時間割のOCRに失敗しました:", error);

    status.textContent =
      error.message ||
      "読み取りに失敗しました。";

  } finally {
    if (imageUrl) {
      URL.revokeObjectURL(imageUrl);
    }

    readButton.disabled = false;
  }
}
