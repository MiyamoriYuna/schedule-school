const DB_NAME = "SchoolLifeApp";
const DB_VERSION = 8;

const USER_STORE = "user";
const SUBJECT_STORE = "subjects";
const TIMETABLE_STORE = "timetable";
const BELONGINGS_STORE = "belongings";
const DAILY_BELONGINGS_STORE = "dailyBelongings";
const WEEKLY_TIMETABLE_STORE = "weeklyTimetable";
const DAILY_CHECK_STORE = "dailyBelongingChecks";
const EVENTS_STORE = "events";
const TODO_STORE = "todos";

// ==============================
// データベースを開く
// ==============================

function openDatabase() {

  return new Promise((resolve, reject) => {

    const request =
      indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {

      const db = event.target.result;


      // ユーザー
      if (!db.objectStoreNames.contains(USER_STORE)) {

        db.createObjectStore(USER_STORE, {
          keyPath: "id"
        });

      }


      // 教科・科目
      if (!db.objectStoreNames.contains(SUBJECT_STORE)) {

        db.createObjectStore(SUBJECT_STORE, {
          keyPath: "id"
        });

      }


      // 時間割
      if (!db.objectStoreNames.contains(TIMETABLE_STORE)) {

        db.createObjectStore(TIMETABLE_STORE, {
          keyPath: "id"
        });

      }
      // 日付ごとの持ち物チェック状態
      if (!db.objectStoreNames.contains(DAILY_CHECK_STORE)) {
  　　　db.createObjectStore(DAILY_CHECK_STORE, {
    　　　keyPath: "date"
  　　　});
　　　}

      // 教科ごとの持ち物
      if (!db.objectStoreNames.contains(BELONGINGS_STORE)) {

        db.createObjectStore(BELONGINGS_STORE, {
          keyPath: "subjectId"
        });

      }


      // 毎日持っていくもの
      if (!db.objectStoreNames.contains(DAILY_BELONGINGS_STORE)) {

        db.createObjectStore(DAILY_BELONGINGS_STORE, {
          keyPath: "id"
        });

      }

      // 高校の週別時間割
if (!db.objectStoreNames.contains(WEEKLY_TIMETABLE_STORE)) {
  db.createObjectStore(WEEKLY_TIMETABLE_STORE, {
    keyPath: "id"
  });
}

      // 予定
if (!db.objectStoreNames.contains(EVENTS_STORE)) {
  db.createObjectStore(EVENTS_STORE, {
    keyPath: "id"
  });
}

      // やることリスト
if (!db.objectStoreNames.contains(TODO_STORE)) {
  db.createObjectStore(TODO_STORE, {
    keyPath: "id"
  });
}

    };


    request.onsuccess = () => {

      resolve(request.result);

    };


    request.onerror = () => {

      reject(request.error);

    };

  });

}


// ==============================
// ユーザー情報
// ==============================

async function saveUser(user) {

  const db = await openDatabase();

  return new Promise((resolve, reject) => {

    const transaction =
      db.transaction(USER_STORE, "readwrite");

    const store =
      transaction.objectStore(USER_STORE);

    store.put(user);

    transaction.oncomplete = () => {

      db.close();

      resolve();

    };

    transaction.onerror = () => {

      db.close();

      reject(transaction.error);

    };

  });

}


async function getUser() {

  const db = await openDatabase();

  return new Promise((resolve, reject) => {

    const transaction =
      db.transaction(USER_STORE, "readonly");

    const store =
      transaction.objectStore(USER_STORE);

    const request =
      store.get("current");

    request.onsuccess = () => {

      db.close();

      resolve(request.result);

    };

    request.onerror = () => {

      db.close();

      reject(request.error);

    };

  });

}


// ==============================
// 教科・科目
// ==============================

async function saveSubjects(subjects) {

  const db = await openDatabase();

  return new Promise((resolve, reject) => {

    const transaction =
      db.transaction(SUBJECT_STORE, "readwrite");

    const store =
      transaction.objectStore(SUBJECT_STORE);

    const clearRequest =
      store.clear();

    clearRequest.onsuccess = () => {

      subjects.forEach(subject => {

        store.put(subject);

      });

    };

    transaction.oncomplete = () => {

      db.close();

      resolve();

    };

    transaction.onerror = () => {

      db.close();

      reject(transaction.error);

    };

  });

}



// ==============================
// 時間割設定
// ==============================

let currentGrade = "";
let availableSubjects = [];
let currentWeekStart = "";

// 曜日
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

    // 中学生：基本時間割
    if (currentGrade.startsWith("中学")) {
      modeInfo.textContent =
        "管理方式：基本時間割（通常は同じ時間割を使用します）";

      weekSelector.style.display = "none";
    }

    // 高校生：週別時間割
    else if (currentGrade.startsWith("高校")) {
      modeInfo.textContent =
        "管理方式：週別時間割（週ごとに時間割を設定します）";

      weekSelector.style.display = "block";

      currentWeekStart = getMondayDateString(new Date());

      const weekStartDate =
        document.getElementById("weekStartDate");

      weekStartDate.value = currentWeekStart;

      updateWeekInfo();

      // 選択した日付を含む週の時間割に切り替える
      weekStartDate.addEventListener("change", async (event) => {
        if (!event.target.value) {
          return;
        }

        const selectedDate =
          new Date(`${event.target.value}T00:00:00`);

        currentWeekStart =
          getMondayDateString(selectedDate);

        // 入力欄も月曜日の日付にそろえる
        event.target.value = currentWeekStart;

        updateWeekInfo();

        await loadTimetable();
      });
    }

    // 学年が正しく登録されていない場合
    else {
      modeInfo.textContent = "学年を確認してください。";
      return;
    }

    // 教科一覧を取得
    availableSubjects = await getSubjects();

    // 時間割の表を作成
    createTimetable();

    // 保存済みの時間割を読み込む
    await loadTimetable();

    // 保存ボタン
    document
      .getElementById("saveTimetableButton")
      .addEventListener("click", saveCurrentTimetable);

    // 写真プレビュー機能
    setupTimetablePhotoPreview();

  } catch (error) {
    console.error("時間割設定の初期化に失敗しました:", error);

    alert(
      "時間割設定を読み込めませんでした。ページを再読み込みしてください。"
    );
  }
});

// ==============================
// 指定した日付を含む週の月曜日を取得
// ==============================

function getMondayDateString(date) {
  const monday = new Date(date);

  const day = monday.getDay();

  // 日曜日なら6日前、それ以外は月曜日まで戻す
  const difference = day === 0 ? -6 : 1 - day;

  monday.setDate(monday.getDate() + difference);

  const year = monday.getFullYear();
  const month = String(monday.getMonth() + 1).padStart(2, "0");
  const dayOfMonth = String(monday.getDate()).padStart(2, "0");

  return `${year}-${month}-${dayOfMonth}`;
}

// ==============================
// 対象の週を表示
// ==============================

function updateWeekInfo() {
  const date = new Date(`${currentWeekStart}T00:00:00`);

  // 月曜日から5日後の土曜日
  const saturday = new Date(date);
  saturday.setDate(date.getDate() + 5);

  const formatDate = (value) =>
    `${value.getMonth() + 1}/${value.getDate()}`;

  document.getElementById("weekInfo").textContent =
    `${formatDate(date)}〜${formatDate(saturday)} の時間割`;
}

// ==============================
// 時限数
// ==============================

function getPeriodCount() {
  // 中学生は6限まで
  if (currentGrade.startsWith("中学")) {
    return 6;
  }

  // 高校生
  if (currentGrade.startsWith("高校")) {
    // 高校3年生は8限まで
    if (
      currentGrade === "高校3年" ||
      currentGrade === "高校3年生"
    ) {
      return 8;
    }

    // 高校1・2年生は7限まで
    return 7;
  }

  return 6;
}

// ==============================
// 時限名
// ==============================

function getPeriodName(period) {
  // 高校3年生の8限目は補習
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

  // ------------------------------
  // ヘッダー
  // ------------------------------

  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");

  // 左上の空欄
  const emptyHeader = document.createElement("th");
  emptyHeader.textContent = "";
  headerRow.appendChild(emptyHeader);

  // 曜日
  days.forEach(day => {
    const th = document.createElement("th");
    th.textContent = `${day.name}曜日`;
    headerRow.appendChild(th);
  });

  thead.appendChild(headerRow);
  table.appendChild(thead);

  // ------------------------------
  // 時間割の入力欄
  // ------------------------------

  const tbody = document.createElement("tbody");
  const periodCount = getPeriodCount();

  for (let period = 1; period <= periodCount; period++) {
    const row = document.createElement("tr");

    // 時限
    const periodCell = document.createElement("th");
    periodCell.textContent = getPeriodName(period);
    row.appendChild(periodCell);

    // 各曜日の教科選択欄
    days.forEach(day => {
      const cell = document.createElement("td");
      const select = document.createElement("select");

      select.className = "timetable-select";
      select.dataset.day = day.id;
      select.dataset.period = period;

      // 未設定
      const emptyOption = document.createElement("option");
      emptyOption.value = "";
      emptyOption.textContent = "未設定";
      select.appendChild(emptyOption);

      // 登録済みの教科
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
  // 入力欄をいったん空にする
  document.querySelectorAll(".timetable-select").forEach(select => {
    select.value = "";
  });

  let timetable = [];

  if (currentGrade.startsWith("高校")) {
    // 高校生：選択中の週の時間割
    timetable = await getWeeklyTimetable(currentWeekStart);

    // 週別時間割がまだ一度も保存されていない場合は、
    // 従来の基本時間割を参考として表示する
    if (
      timetable.length === 0 &&
      !(await hasWeeklyTimetable())
    ) {
      timetable = await getTimetable();
    }
  } else {
    // 中学生：基本時間割
    timetable = await getTimetable();
  }

  // 取得したデータを入力欄に反映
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
    // 未設定の欄は保存しない
    if (!select.value) {
      return;
    }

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
      // 高校生：週別の時間割として保存
      await saveWeeklyTimetable(currentWeekStart, timetable);
    } else {
      // 中学生：基本時間割として保存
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

  // メッセージを3秒後に消す
  setTimeout(() => {
    message.textContent = "";
  }, 3000);
}


// ==============================
// 時間割写真のプレビュー
// ==============================

let timetablePhotoUrl = null;

// 写真選択・取り消し機能を設定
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

  // 写真を選択したとき
  photoInput.addEventListener("change", () => {
    const file = photoInput.files[0];

    if (!file) {
      return;
    }

    // 写真を選択したら読み取りボタンを有効にする
    readButton.disabled = false;

    // 前回の読み取り結果を消す
    const status = document.getElementById("timetableOcrStatus");
    const resultArea = document.getElementById("timetableOcrResult");
    const resultText = document.getElementById("timetableOcrText");

    if (status) status.textContent = "";
    if (resultArea) resultArea.hidden = true;
    if (resultText) resultText.value = "";

    // 画像ファイルか確認
    if (!file.type.startsWith("image/")) {
      alert("画像ファイルを選択してください。");
      photoInput.value = "";
      readButton.disabled = true;
      return;
    }

    // 前の写真のURLを解放
    if (timetablePhotoUrl) {
      URL.revokeObjectURL(timetablePhotoUrl);
    }

    // 選択した写真を表示
    timetablePhotoUrl = URL.createObjectURL(file);

    previewImage.src = timetablePhotoUrl;
    preview.hidden = false;
  });

  // 写真を取り消したとき
  removeButton.addEventListener("click", () => {
    photoInput.value = "";
    readButton.disabled = true;

    previewImage.removeAttribute("src");
    preview.hidden = true;

    // 使用済みURLを解放
    if (timetablePhotoUrl) {
      URL.revokeObjectURL(timetablePhotoUrl);
      timetablePhotoUrl = null;
    }
  });

  // 読み取りボタンを押したとき
  readButton.addEventListener("click", readTimetablePhoto);
}

// ==============================
// 時間割写真の文字読み取り（改善版）
// 現在の学校の時間割形式（月〜金・1〜7限）に対応
// ==============================

let timetableOcrWorker = null;
let timetableOcrWorkerPromise = null;

// OCRエンジンを必要なときだけ読み込む
async function loadTesseract() {
  if (window.Tesseract) return;

  await new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
    script.onload = resolve;
    script.onerror = () => reject(new Error("OCRエンジンを読み込めませんでした。通信環境を確認してください。"));
    document.head.appendChild(script);
  });
}

// 日本語OCRワーカーを作成して再利用する
async function getTesseractWorker(statusElement) {
  if (timetableOcrWorker) return timetableOcrWorker;

  if (!timetableOcrWorkerPromise) {
    timetableOcrWorkerPromise = (async () => {
      await loadTesseract();
      const worker = await Tesseract.createWorker("jpn", 1, {
        logger: (message) => {
          if (!statusElement) return;
          if (message.status === "loading language traineddata") {
            statusElement.textContent = "日本語の読み取りデータを準備しています...";
          } else if (message.status === "recognizing text") {
            statusElement.textContent = `文字を読み取っています... ${Math.round(message.progress * 100)}%`;
          } else if (message.status === "initializing tesseract") {
            statusElement.textContent = "OCRエンジンを準備しています...";
          }
        }
      });

      // 1つのマスを1行の文字として認識させる
      if (typeof worker.setParameters === "function") {
        await worker.setParameters({
          tessedit_pageseg_mode: "7",
          preserve_interword_spaces: "1"
        });
      }
      return worker;
    })().catch((error) => {
      timetableOcrWorkerPromise = null;
      throw error;
    });
  }

  timetableOcrWorker = await timetableOcrWorkerPromise;
  return timetableOcrWorker;
}

// 写真内の曜日・時限ごとのマスの位置
// xは月〜金の左右境界、yは1〜7限の上下境界
const SCHOOL_TIMETABLE_TEMPLATE = {
  x: [0.137, 0.306, 0.473, 0.641, 0.809, 0.988],
  y: [0.222, 0.328, 0.434, 0.544, 0.651, 0.758, 0.865, 0.975],
  dayIds: ["monday", "tuesday", "wednesday", "thursday", "friday"],
  dayNames: ["月", "火", "水", "木", "金"]
};

// マスを切り出し、色付き背景を白に近づけて文字を見やすくする
function makeTimetableCellCanvas(source, x1, y1, x2, y2) {
  const width = x2 - x1;
  const height = y2 - y1;

  // 罫線をOCRに拾わせないよう、マスの端を少し内側にする
  const padX = Math.round(width * 0.055);
  const padY = Math.round(height * 0.12);
  const left = Math.max(0, x1 + padX);
  const top = Math.max(0, y1 + padY);
  const cropWidth = Math.max(1, width - padX * 2);
  const cropHeight = Math.max(1, height - padY * 2);

  // 小さい文字を拡大
  const scale = Math.min(4, Math.max(2, 1100 / Math.max(cropWidth, cropHeight)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(cropWidth * scale);
  canvas.height = Math.round(cropHeight * scale);

  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, left, top, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);

  const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const saturation = max - min;
    const brightness = (r + g + b) / 3;

    // 青・オレンジなどの色付き背景を白にする。
    // 黒に近い文字は彩度が低いため残す。
    let value;
    if (saturation > 28 && brightness > 65) {
      value = 255;
    } else {
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      value = Math.max(0, Math.min(255, (gray - 145) * 1.45 + 145));
    }

    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
  }

  context.putImageData(imageData, 0, 0);
  return canvas;
}

// 空欄判定：背景を白にした画像の中に十分な量の黒い画素があるか調べる
function isTimetableCellBlank(canvas) {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
  let darkPixels = 0;
  let checkedPixels = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4;
      const brightness = (data[index] + data[index + 1] + data[index + 2]) / 3;
      checkedPixels++;
      if (brightness < 115) darkPixels++;
    }
  }

  const inkRatio = darkPixels / Math.max(1, checkedPixels);
  // 紙の汚れ程度の画素は無視する。閾値は写真に合わせた初期値。
  return inkRatio < 0.006;
}

function normalizeOcrSubjectName(value) {
  return String(value || "")
    .normalize("NFKC")
    .replace(/[\s　]/g, "")
    .replace(/[‐‑‒–—ー]/g, "")
    .replace(/[()（）「」『』【】]/g, "")
    .toLowerCase();
}

function getEditDistance(a, b) {
  const previous = Array.from({ length: b.length + 1 }, (_, i) => i);

  for (let i = 1; i <= a.length; i++) {
    let diagonal = previous[0];
    previous[0] = i;

    for (let j = 1; j <= b.length; j++) {
      const above = previous[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      previous[j] = Math.min(
        previous[j] + 1,
        previous[j - 1] + 1,
        diagonal + cost
      );
      diagonal = above;
    }
  }

  return previous[b.length];
}

// OCR文字に近い登録済み科目を候補として取得する
function findSubjectCandidates(ocrText) {
  const target = normalizeOcrSubjectName(ocrText);
  if (!target) return [];

  return availableSubjects
    .map(subject => {
      const name = normalizeOcrSubjectName(subject.name);
      const distance = getEditDistance(target, name);
      const length = Math.max(target.length, name.length, 1);
      return { subject, similarity: 1 - distance / length };
    })
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 3);
}

// OCR結果を時間割の入力欄に反映する
// 自信のない候補は誤登録防止のため自動入力しない
function applyTimetableOcrResult() {
  const resultText = document.getElementById("timetableOcrText");
  const message = document.getElementById("timetableOcrApplyMessage");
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
    const match = line.match(/^【([月火水木金])・([1-7])限】\s*(.*)$/);
    if (!match) return;

    const [, dayName, periodText, rawSubject] = match;
    const text = rawSubject.trim();

    if (!text || text === "（空欄）" || text === "(空欄)") return;

    const candidates = findSubjectCandidates(text);
    const best = candidates[0];
    const second = candidates[1];

    const confident = best &&
      best.similarity >= 0.78 &&
      (!second || best.similarity - second.similarity >= 0.10);

    if (!confident) {
      unmatched++;
      return;
    }

    const selector =
      `.timetable-select[data-day="${dayMap[dayName]}"][data-period="${Number(periodText)}"]`;

    const select = document.querySelector(selector);

    if (select) {
      select.value = String(best.subject.id);
      applied++;
    }
  });

  if (message) {
    message.textContent =
      `自動入力：${applied}マス。確認が必要：${unmatched}マス。入力結果を確認してから保存してください。`;
  }
}

// ==============================
// 写真を読み取り、全35マスの結果を表示する
// ==============================

async function readTimetablePhoto() {
  const photoInput = document.getElementById("timetablePhoto");
  const status = document.getElementById("timetableOcrStatus");
  const resultArea = document.getElementById("timetableOcrResult");
  const resultText = document.getElementById("timetableOcrText");
  const readButton = document.getElementById("readTimetablePhotoButton");
  const file = photoInput?.files?.[0];

  if (!file) {
    alert("先に時間割の写真を選択してください。");
    return;
  }

  if (!status || !resultArea || !resultText || !readButton) return;

  readButton.disabled = true;
  resultArea.hidden = true;
  status.textContent = "写真を準備しています...";

  let imageUrl = null;

  try {
    const image = new Image();
    imageUrl = URL.createObjectURL(file);

    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("写真を開けませんでした。"));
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
    const total = 35;
    let done = 0;

    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        const x1 = Math.round(template.x[col] * source.width);
        const x2 = Math.round(template.x[col + 1] * source.width);
        const y1 = Math.round(template.y[row] * source.height);
        const y2 = Math.round(template.y[row + 1] * source.height);

        const crop =
          makeTimetableCellCanvas(source, x1, y1, x2, y2);

        const dayName = template.dayNames[col];
        const period = row + 1;

        let recognizedText = "（空欄）";

        // 先に空欄かどうかを調べ、空欄ならOCRを省略する
        if (!isTimetableCellBlank(crop)) {
          const result = await worker.recognize(crop);

          recognizedText = String(result.data.text || "")
            .replace(/[\r\n]+/g, " ")
            .replace(/[|｜]/g, " ")
            .replace(/\s+/g, " ")
            .trim();

          if (!recognizedText) {
            recognizedText = "（空欄）";
          }
        }

        lines.push(
          `【${dayName}・${period}限】${recognizedText}`
        );

        done++;

        status.textContent =
          `時間割を読み取っています... ${done}/${total}マス`;
      }
    }

    resultText.value = lines.join("\n");
    resultArea.hidden = false;

    status.textContent =
      "読み取りが完了しました。誤認識がないか確認・修正してから「時間割に反映」を押してください。";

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

// ==============================
// OCR結果を時間割に反映するボタン
// ==============================

document.addEventListener("DOMContentLoaded", () => {
  const applyButton =
    document.getElementById("applyTimetableOcrButton");

  if (applyButton) {
    applyButton.addEventListener(
      "click",
      applyTimetableOcrResult
    );
  }
});



// ========================================
// 教科を1件ずつ保存
// ========================================

async function saveSubject(subject) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      SUBJECT_STORE,
      "readwrite"
    );

    const store = transaction.objectStore(SUBJECT_STORE);

    store.put(subject);

    transaction.oncomplete = () => {
      db.close();
      resolve();
    };

    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };

    transaction.onabort = () => {
      db.close();
      reject(transaction.error);
    };
  });
}


// ========================================
// 教科を削除（使用中でも削除する）
// ========================================

async function deleteSubjectIfUnused(subjectId) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      [SUBJECT_STORE],
      "readwrite"
    );

    const store = transaction.objectStore(SUBJECT_STORE);

    store.delete(subjectId);

    transaction.oncomplete = () => {
      db.close();
      resolve();
    };

    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };

    transaction.onabort = () => {
      db.close();
      reject(transaction.error);
    };
  });
}



// ==============================
// 時間割
// ==============================

async function saveTimetable(timetable) {

  const db = await openDatabase();

  return new Promise((resolve, reject) => {

    const transaction =
      db.transaction(TIMETABLE_STORE, "readwrite");

    const store =
      transaction.objectStore(TIMETABLE_STORE);

    const clearRequest =
      store.clear();

    clearRequest.onsuccess = () => {

      timetable.forEach(item => {

        store.put(item);

      });

    };

    transaction.oncomplete = () => {

      db.close();

      resolve();

    };

    transaction.onerror = () => {

      db.close();

      reject(transaction.error);

    };

  });

}


async function getTimetable() {

  const db = await openDatabase();

  return new Promise((resolve, reject) => {

    const transaction =
      db.transaction(TIMETABLE_STORE, "readonly");

    const store =
      transaction.objectStore(TIMETABLE_STORE);

    const request =
      store.getAll();

    request.onsuccess = () => {

      db.close();

      resolve(request.result);

    };

    request.onerror = () => {

      db.close();

      reject(request.error);

    };

  });

}


// ==============================
// 教科ごとの持ち物
// ==============================

async function saveBelongings(belongings) {

  const db = await openDatabase();

  return new Promise((resolve, reject) => {

    const transaction =
      db.transaction(BELONGINGS_STORE, "readwrite");

    const store =
      transaction.objectStore(BELONGINGS_STORE);

    const clearRequest =
      store.clear();

    clearRequest.onsuccess = () => {

      belongings.forEach(item => {

        store.put(item);

      });

    };

    transaction.oncomplete = () => {

      db.close();

      resolve();

    };

    transaction.onerror = () => {

      db.close();

      reject(transaction.error);

    };

  });

}


async function getBelongings() {

  const db = await openDatabase();

  return new Promise((resolve, reject) => {

    const transaction =
      db.transaction(BELONGINGS_STORE, "readonly");

    const store =
      transaction.objectStore(BELONGINGS_STORE);

    const request =
      store.getAll();

    request.onsuccess = () => {

      db.close();

      resolve(request.result);

    };

    request.onerror = () => {

      db.close();

      reject(request.error);

    };

  });

}


// ==============================
// 毎日持っていくもの
// ==============================

async function saveDailyBelongings(items) {

  const db = await openDatabase();

  return new Promise((resolve, reject) => {

    const transaction =
      db.transaction(DAILY_BELONGINGS_STORE, "readwrite");

    const store =
      transaction.objectStore(DAILY_BELONGINGS_STORE);

    const clearRequest =
      store.clear();

    clearRequest.onsuccess = () => {

      items.forEach(item => {

        store.put(item);

      });

    };

    transaction.oncomplete = () => {

      db.close();

      resolve();

    };

    transaction.onerror = () => {

      db.close();

      reject(transaction.error);

    };

  });

}


async function getDailyBelongings() {

  const db = await openDatabase();

  return new Promise((resolve, reject) => {

    const transaction =
      db.transaction(
        DAILY_BELONGINGS_STORE,
        "readonly"
      );

    const store =
      transaction.objectStore(
        DAILY_BELONGINGS_STORE
      );

    const request =
      store.getAll();

    request.onsuccess = () => {

      db.close();

      resolve(request.result);

    };

    request.onerror = () => {

      db.close();

      reject(request.error);

    };

  });

}


/* ==============================
   高校の週別時間割
============================== */

// 指定した週の時間割を保存
async function saveWeeklyTimetable(weekStart, timetable) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      WEEKLY_TIMETABLE_STORE,
      "readwrite"
    );

    const store = transaction.objectStore(
      WEEKLY_TIMETABLE_STORE
    );

    // 同じ週のデータだけを削除する
    const request = store.getAll();

    request.onsuccess = () => {
      request.result
        .filter(item => item.weekStart === weekStart)
        .forEach(item => store.delete(item.id));

      // 新しい時間割を保存する
      timetable.forEach(item => {
        store.put({
          ...item,
          id: `${weekStart}-${item.day}-${item.period}`,
          weekStart
        });
      });
    };

    transaction.oncomplete = () => {
      db.close();
      resolve();
    };

    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };

    transaction.onabort = () => {
      db.close();
      reject(transaction.error || new Error("保存に失敗しました"));
    };
  });
}


// 指定した週の時間割を読み込む
async function getWeeklyTimetable(weekStart) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      WEEKLY_TIMETABLE_STORE,
      "readonly"
    );

    const store = transaction.objectStore(
      WEEKLY_TIMETABLE_STORE
    );

    const request = store.getAll();

    request.onsuccess = () => {
      const timetable = request.result.filter(
        item => item.weekStart === weekStart
      );

      db.close();
      resolve(timetable);
    };

    request.onerror = () => {
      db.close();
      reject(request.error);
    };
  });
}


// 週別時間割が登録済みか確認する
async function hasWeeklyTimetable() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      WEEKLY_TIMETABLE_STORE,
      "readonly"
    );

    const store = transaction.objectStore(
      WEEKLY_TIMETABLE_STORE
    );

    const request = store.count();

    request.onsuccess = () => {
      db.close();
      resolve(request.result > 0);
    };

    request.onerror = () => {
      db.close();
      reject(request.error);
    };
  });
}


// ==============================
// 日付ごとの持ち物チェック状態
// ==============================

// チェック状態を保存する
async function saveDailyBelongingChecks(date, checkedItems) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      DAILY_CHECK_STORE,
      "readwrite"
    );

    transaction.objectStore(DAILY_CHECK_STORE).put({
      date: date,
      checkedItems: checkedItems
    });

    transaction.oncomplete = () => {
      db.close();
      resolve();
    };

    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };

    transaction.onabort = () => {
      db.close();
      reject(transaction.error || new Error("保存に失敗しました"));
    };
  });
}

// 指定した日のチェック状態を読み込む
async function getDailyBelongingChecks(date) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      DAILY_CHECK_STORE,
      "readonly"
    );

    const request = transaction
      .objectStore(DAILY_CHECK_STORE)
      .get(date);

    request.onsuccess = () => {
      db.close();

      resolve(
        request.result?.checkedItems || {}
      );
    };

    request.onerror = () => {
      db.close();
      reject(request.error);
    };
  });
}

/* ==============================
   予定の保存・取得・削除
============================== */

// 予定を保存する
async function saveEvent(eventData) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      EVENTS_STORE,
      "readwrite"
    );

    transaction.objectStore(EVENTS_STORE).put(eventData);

    transaction.oncomplete = () => {
      db.close();
      resolve();
    };

    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };

    transaction.onabort = () => {
      db.close();
      reject(transaction.error || new Error("予定の保存に失敗しました"));
    };
  });
}

// すべての予定を取得する
async function getEvents() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      EVENTS_STORE,
      "readonly"
    );

    const request = transaction
      .objectStore(EVENTS_STORE)
      .getAll();

    request.onsuccess = () => {
      const events = request.result;
      db.close();
      resolve(events);
    };

    request.onerror = () => {
      db.close();
      reject(request.error);
    };
  });
}

// 指定した予定を削除する
async function deleteEvent(eventId) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      EVENTS_STORE,
      "readwrite"
    );

    transaction.objectStore(EVENTS_STORE).delete(eventId);

    transaction.oncomplete = () => {
      db.close();
      resolve();
    };

    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };
  });
}

// ==============================
// やることリスト
// ==============================

// やることを1件保存・更新する
async function saveTodo(todo) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(TODO_STORE, "readwrite");
    transaction.objectStore(TODO_STORE).put(todo);

    transaction.oncomplete = () => {
      db.close();
      resolve();
    };

    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };

    transaction.onabort = () => {
      db.close();
      reject(transaction.error || new Error("保存に失敗しました"));
    };
  });
}

// すべてのやることを取得する
async function getTodos() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(TODO_STORE, "readonly");
    const request = transaction.objectStore(TODO_STORE).getAll();

    request.onsuccess = () => {
      const todos = request.result;
      db.close();
      resolve(todos);
    };

    request.onerror = () => {
      db.close();
      reject(request.error);
    };
  });
}

// やることを削除する
async function deleteTodo(todoId) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(TODO_STORE, "readwrite");
    transaction.objectStore(TODO_STORE).delete(todoId);

    transaction.oncomplete = () => {
      db.close();
      resolve();
    };

    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };
  });
}
