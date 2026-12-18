
// ==============================
// 時間割設定
// ==============================

let currentGrade = "";
let availableSubjects = [];
let currentWeekStart = "";

const days = [
  { id: "monday", name: "月" },
  { id: "tuesday", name: "火" },
  { id: "wednesday", name: "水" },
  { id: "thursday", name: "木" },
  { id: "friday", name: "金" },
  { id: "saturday", name: "土" }
];

// ==============================
// 初期化
// ==============================

document.addEventListener("DOMContentLoaded", async () => {
  try {
    const user = await getUser();

    if (!user) {
      alert("先に設定画面で学年を登録してください。");
      return;
    }

    currentGrade = user.grade;

    document.getElementById("gradeInfo").textContent =
      `現在の学年：${currentGrade}`;

    const modeInfo =
      document.getElementById("timetableModeInfo");

    const weekSelector =
      document.getElementById("weekSelectorContainer");

    if (currentGrade.startsWith("中学")) {
      modeInfo.textContent =
        "管理方式：基本時間割（通常は同じ時間割を使用します）";

      weekSelector.style.display = "none";

    } else if (currentGrade.startsWith("高校")) {
      modeInfo.textContent =
        "管理方式：週別時間割（週ごとに時間割を設定します）";

      weekSelector.style.display = "block";

      currentWeekStart = getMondayDateString(new Date());

      const weekStartDate =
        document.getElementById("weekStartDate");

      weekStartDate.value = currentWeekStart;

      updateWeekInfo();

      weekStartDate.addEventListener("change", async event => {
        if (!event.target.value) return;

        const selectedDate =
          new Date(`${event.target.value}T00:00:00`);

        currentWeekStart =
          getMondayDateString(selectedDate);

        event.target.value = currentWeekStart;

        updateWeekInfo();

        await loadTimetable();
      });

    } else {
      modeInfo.textContent = "学年を確認してください。";
      return;
    }

    availableSubjects = await getSubjects();

    createTimetable();

    await loadTimetable();

    document
      .getElementById("saveTimetableButton")
      .addEventListener("click", saveCurrentTimetable);

    setupTimetablePhotoPreview();

    setupTimetableOcrApplyButton();

  } catch (error) {
    console.error("時間割設定の初期化に失敗しました:", error);

    alert(
      "時間割設定を読み込めませんでした。ページを再読み込みしてください。"
    );
  }
});

// ==============================
// 日付・週の管理
// ==============================

function getMondayDateString(date) {
  const monday = new Date(date);

  const day = monday.getDay();
  const difference = day === 0 ? -6 : 1 - day;

  monday.setDate(monday.getDate() + difference);

  const year = monday.getFullYear();
  const month = String(monday.getMonth() + 1).padStart(2, "0");
  const dayOfMonth = String(monday.getDate()).padStart(2, "0");

  return `${year}-${month}-${dayOfMonth}`;
}

function updateWeekInfo() {
  const date = new Date(`${currentWeekStart}T00:00:00`);

  const saturday = new Date(date);
  saturday.setDate(date.getDate() + 5);

  const formatDate = value =>
    `${value.getMonth() + 1}/${value.getDate()}`;

  document.getElementById("weekInfo").textContent =
    `${formatDate(date)}〜${formatDate(saturday)} の時間割`;
}

// ==============================
// 時限数
// ==============================

function getPeriodCount() {
  if (currentGrade.startsWith("中学")) {
    return 6;
  }

  if (currentGrade.startsWith("高校")) {
    if (
      currentGrade === "高校3年" ||
      currentGrade === "高校3年生"
    ) {
      return 8;
    }

    return 7;
  }

  return 6;
}

function getPeriodName(period) {
  if (
    currentGrade.startsWith("高校") &&
    (
      currentGrade === "高校3年" ||
      currentGrade === "高校3年生"
    ) &&
    period === 8
  ) {
    return "補習";
  }

  return `${period}限`;
}

// ==============================
// 時間割の表を作成
// ==============================

function createTimetable() {
  const container =
    document.getElementById("timetableContainer");

  container.innerHTML = "";

  const table = document.createElement("table");
  table.className = "timetable-setting";

  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");

  const emptyHeader = document.createElement("th");
  headerRow.appendChild(emptyHeader);

  days.forEach(day => {
    const th = document.createElement("th");
    th.textContent = `${day.name}曜日`;
    headerRow.appendChild(th);
  });

  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  const periodCount = getPeriodCount();

  for (let period = 1; period <= periodCount; period++) {
    const row = document.createElement("tr");

    const periodCell = document.createElement("th");
    periodCell.textContent = getPeriodName(period);
    row.appendChild(periodCell);

    days.forEach(day => {
      const cell = document.createElement("td");
      const select = document.createElement("select");

      select.className = "timetable-select";
      select.dataset.day = day.id;
      select.dataset.period = period;

      const emptyOption = document.createElement("option");
      emptyOption.value = "";
      emptyOption.textContent = "未設定";
      select.appendChild(emptyOption);

      availableSubjects.forEach(subject => {
        const option = document.createElement("option");

        option.value = subject.id;
        option.textContent = subject.name;

        select.appendChild(option);
      });

      cell.appendChild(select);
      row.appendChild(cell);
    });

    tbody.appendChild(row);
  }

  table.appendChild(tbody);
  container.appendChild(table);
}

// ==============================
// 保存されている時間割を読み込む
// ==============================

async function loadTimetable() {
  document.querySelectorAll(".timetable-select").forEach(select => {
    select.value = "";
  });

  let timetable = [];

  if (currentGrade.startsWith("高校")) {
    timetable = await getWeeklyTimetable(currentWeekStart);

    if (
      timetable.length === 0 &&
      !(await hasWeeklyTimetable())
    ) {
      timetable = await getTimetable();
    }
  } else {
    timetable = await getTimetable();
  }

  timetable.forEach(item => {
    const selector =
      `.timetable-select[data-day="${item.day}"][data-period="${item.period}"]`;

    const select = document.querySelector(selector);

    if (select) {
      select.value = item.subjectId;
    }
  });
}

// ==============================
// 時間割を保存
// ==============================

async function saveCurrentTimetable() {
  const selects =
    document.querySelectorAll(".timetable-select");

  const timetable = [];

  selects.forEach(select => {
    if (!select.value) return;

    timetable.push({
      id: `${select.dataset.day}-${select.dataset.period}`,
      day: select.dataset.day,
      period: Number(select.dataset.period),
      subjectId: select.value
    });
  });

  const saveButton =
    document.getElementById("saveTimetableButton");

  const message =
    document.getElementById("saveMessage");

  try {
    saveButton.disabled = true;
    message.textContent = "保存しています……";

    if (currentGrade.startsWith("高校")) {
      await saveWeeklyTimetable(currentWeekStart, timetable);
    } else {
      await saveTimetable(timetable);
    }

    message.textContent = "時間割を保存しました！";

  } catch (error) {
    console.error("時間割の保存に失敗しました:", error);

    message.textContent =
      "保存に失敗しました。データベースの設定を確認してください。";

  } finally {
    saveButton.disabled = false;
  }

  setTimeout(() => {
    message.textContent = "";
  }, 3000);
}

// ==============================
// 写真プレビュー
// ==============================

let timetablePhotoUrl = null;

function setupTimetablePhotoPreview() {
  const photoInput =
    document.getElementById("timetablePhoto");

  const preview =
    document.getElementById("timetablePhotoPreview");

  const previewImage =
    document.getElementById("timetablePhotoImage");

  const removeButton =
    document.getElementById("removeTimetablePhotoButton");

  const readButton =
    document.getElementById("readTimetablePhotoButton");

  if (
    !photoInput ||
    !preview ||
    !previewImage ||
    !removeButton ||
    !readButton
  ) {
    return;
  }

  photoInput.addEventListener("change", () => {
    const file = photoInput.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("画像ファイルを選択してください。");
      photoInput.value = "";
      readButton.disabled = true;
      return;
    }

    readButton.disabled = false;

    const status =
      document.getElementById("timetableOcrStatus");

    const resultArea =
      document.getElementById("timetableOcrResult");

    const resultText =
      document.getElementById("timetableOcrText");

    if (status) status.textContent = "";
    if (resultArea) resultArea.hidden = true;
    if (resultText) resultText.value = "";

    removeTimetableOcrDebug();

    if (timetablePhotoUrl) {
      URL.revokeObjectURL(timetablePhotoUrl);
    }

    timetablePhotoUrl = URL.createObjectURL(file);

    previewImage.src = timetablePhotoUrl;
    preview.hidden = false;
  });

  removeButton.addEventListener("click", () => {
    photoInput.value = "";
    readButton.disabled = true;

    previewImage.removeAttribute("src");
    preview.hidden = true;

    if (timetablePhotoUrl) {
      URL.revokeObjectURL(timetablePhotoUrl);
      timetablePhotoUrl = null;
    }

    removeTimetableOcrDebug();
  });

  readButton.addEventListener(
    "click",
    readTimetablePhoto
  );
}

// ==============================
// OCRエンジン
// ==============================

let timetableOcrWorker = null;
let timetableOcrWorkerPromise = null;

async function loadTesseract() {
  if (window.Tesseract) return;

  await new Promise((resolve, reject) => {
    const script = document.createElement("script");

    script.src =
      "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";

    script.onload = resolve;

    script.onerror = () => {
      reject(
        new Error(
          "OCRエンジンを読み込めませんでした。通信環境を確認してください。"
        )
      );
    };

    document.head.appendChild(script);
  });
}

async function getTesseractWorker(statusElement) {
  if (timetableOcrWorker) {
    return timetableOcrWorker;
  }

  if (!timetableOcrWorkerPromise) {
    timetableOcrWorkerPromise = (async () => {
      await loadTesseract();

      const worker = await Tesseract.createWorker("jpn+eng", 1, {
        logger: message => {
          if (!statusElement) return;

          if (
            message.status === "loading language traineddata"
          ) {
            statusElement.textContent =
              "日本語・英数字の読み取りデータを準備しています...";

          } else if (
            message.status === "recognizing text"
          ) {
            statusElement.textContent =
              `文字を読み取っています... ${Math.round(
                message.progress * 100
              )}%`;

          } else if (
            message.status === "initializing tesseract"
          ) {
            statusElement.textContent =
              "OCRエンジンを準備しています...";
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

// ==============================
// 時間割の位置情報
// ==============================

// 今回の写真の比率を基準にした座標。
// xは曜日の境界、yは各時限の境界。
// 写真の周囲に余白が大きく入る場合は再調整が必要。

const SCHOOL_TIMETABLE_TEMPLATE = {
  x: [
    0.137,
    0.309,
    0.475,
    0.641,
    0.805,
    0.967
  ],

  y: [
    0.187,
    0.277,
    0.369,
    0.461,
    0.554,
    0.645,
    0.746,
    0.841
  ],

  dayIds: [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday"
  ],

  dayNames: [
    "月",
    "火",
    "水",
    "木",
    "金"
  ]
};

// ==============================
// 画像加工
// ==============================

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

  // 罫線を避けるため、マスの内側を切り取る
  const padX = Math.round(width * 0.045);
  const padY = Math.round(height * 0.075);

  const left = Math.max(0, x1 + padX);
  const top = Math.max(0, y1 + padY);

  const cropWidth = Math.max(1, width - padX * 2);
  const cropHeight = Math.max(1, height - padY * 2);

  // 文字を拡大
  const scale = 4;

  const canvas = document.createElement("canvas");

  canvas.width = Math.round(cropWidth * scale);
  canvas.height = Math.round(cropHeight * scale);

  const context = canvas.getContext(
    "2d",
    { willReadFrequently: true }
  );

  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";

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

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);

    const saturation = max - min;

    const gray =
      0.299 * r +
      0.587 * g +
      0.114 * b;

    let value;

    // 青・オレンジなどの背景色を白に近づける
    if (saturation > 30 && gray > 55) {
      value = 255;

    } else if (mode === "normal") {
      value = gray;

    } else if (mode === "contrast") {
      value = Math.max(
        0,
        Math.min(255, (gray - 125) * 1.7 + 125)
      );

    } else {
      value = gray < 170 ? 0 : 255;
    }

    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
    data[i + 3] = 255;
  }

  context.putImageData(imageData, 0, 0);

  return canvas;
}

// ==============================
// 空欄判定
// ==============================

function isTimetableCellBlank(canvas) {
  const context = canvas.getContext(
    "2d",
    { willReadFrequently: true }
  );

  const {
    data,
    width,
    height
  } = context.getImageData(
    0,
    0,
    canvas.width,
    canvas.height
  );

  let darkPixels = 0;
  let checkedPixels = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4;

      const brightness =
        (
          data[index] +
          data[index + 1] +
          data[index + 2]
        ) / 3;

      checkedPixels++;

      if (brightness < 115) {
        darkPixels++;
      }
    }
  }

  const inkRatio =
    darkPixels / Math.max(1, checkedPixels);

  return inkRatio < 0.006;
}

// ==============================
// OCR文字列の正規化
// ==============================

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

// ==============================
// 文字列の編集距離
// ==============================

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
      const cost =
        a[i - 1] === b[j - 1] ? 0 : 1;

      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }

  return matrix[a.length][b.length];
}

// ==============================
// 科目名の類似度
// ==============================

function calculateSubjectSimilarity(ocrText, subjectName) {
  const a = normalizeOcrSubjectName(ocrText);
  const b = normalizeOcrSubjectName(subjectName);

  if (!a || !b) return 0;
  if (a === b) return 1;

  const distance = getEditDistance(a, b);
  const maxLength = Math.max(a.length, b.length);

  return Math.max(0, 1 - distance / maxLength);
}

// ==============================
// 登録済み科目との照合
// ==============================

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

    return {
      subject,
      similarity
    };
  });

  return candidates
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 3);
}

// ==============================
// 複数のOCR結果を比較
// ==============================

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

  // 登録科目との類似度も考慮して候補を評価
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

// ==============================
// 科目候補を判定
// ==============================

function judgeOcrSubject(ocrText) {
  const candidates =
    findSubjectCandidates(ocrText);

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
    best.similarity -
    (second ? second.similarity : 0);

  // 短い文字列は誤判定しやすいため、厳しめに判定
  const normalized =
    normalizeOcrSubjectName(ocrText);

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

// ==============================
// OCR結果を時間割に反映
// ==============================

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

// ==============================
// OCR結果反映ボタン
// ==============================

function setupTimetableOcrApplyButton() {
  const applyButton =
    document.getElementById("applyTimetableOcrButton");

  if (!applyButton) return;

  applyButton.addEventListener(
    "click",
    applyTimetableOcrResult
  );
}

// ==============================
// 切り出し画像の確認表示
// ==============================

function removeTimetableOcrDebug() {
  const oldGrid =
    document.getElementById("timetableOcrDebugGrid");

  if (oldGrid) {
    oldGrid.remove();
  }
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
    "文字が途中で切れていないか、隣のマスが入り込んでいないか確認してください。";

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
    image.alt = `${cell.dayName}曜日 ${cell.period}限の切り出し画像`;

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

// ==============================
// 時間割写真を読み取る
// ==============================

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
  status.textContent = "写真を準備しています...";

  let imageUrl = null;

  // デバッグ画像のURLを最後に解放するために保持
  const debugUrls = [];

  try {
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

    const ratio = source.width / source.height;

    if (ratio < 1.55 || ratio > 2.25) {
      throw new Error(
        "写真の縦横比が想定と異なります。時間割の表全体が入るように横向きで撮影してください。"
      );
    }

    const worker = await getTesseractWorker(status);

    const template = SCHOOL_TIMETABLE_TEMPLATE;

    const lines = [];
    const debugCells = [];

    const total = 35;
    let done = 0;

    // 月〜金の5曜日、1〜7限の35マス
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        const x1 = Math.round(
          template.x[col] * source.width
        );

        const x2 = Math.round(
          template.x[col + 1] * source.width
        );

        const y1 = Math.round(
          template.y[row] * source.height
        );

        const y2 = Math.round(
          template.y[row + 1] * source.height
        );

        const dayName = template.dayNames[col];
        const period = row + 1;

        const normalCrop = makeTimetableCellCanvas(
          source,
          x1,
          y1,
          x2,
          y2,
          "normal"
        );

        let recognizedText = "（空欄）";

        if (!isTimetableCellBlank(normalCrop)) {
          const ocrResults = [];

          const modes = [
            "normal",
            "contrast",
            "threshold"
          ];

          for (const mode of modes) {
            const crop = mode === "normal"
              ? normalCrop
              : makeTimetableCellCanvas(
                  source,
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

            if (text) {
              ocrResults.push(text);
            }
          }

          recognizedText =
            selectBestOcrResult(ocrResults) || "（空欄）";
        }

        lines.push(
          `【${dayName}・${period}限】${recognizedText}`
        );

        // 確認用画像を保存
        const debugCanvas = normalCrop;

        const debugUrl = debugCanvas.toDataURL("image/png");
        debugUrls.push(debugUrl);

        debugCells.push({
          dayName,
          period,
          text: recognizedText,
          imageUrl: debugUrl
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
      "読み取りが完了しました。切り出し画像と文字を確認し、必要に応じて修正してください。";

  } catch (error) {
    console.error("時間割のOCRに失敗しました:", error);

    status.textContent =
      error.message ||
      "読み取りに失敗しました。通信環境を確認してください。";

  } finally {
    if (imageUrl) {
      URL.revokeObjectURL(imageUrl);
    }

    readButton.disabled = false;
  }
}
