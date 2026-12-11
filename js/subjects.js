
// ========================================
// 教科・科目設定ページ
// ========================================

let currentGrade = "";
let editingSubjectId = null;
let allSubjects = [];

// ========================================
// 並び替え用CSS
// ========================================

function addSubjectReorderStyles() {
  if (document.getElementById("subjectReorderStyles")) {
    return;
  }

  const style = document.createElement("style");
  style.id = "subjectReorderStyles";

  style.textContent = `
    .subject-option {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .subject-information {
      flex: 1;
      min-width: 0;
    }

    .subject-drag-handle {
      border: none;
      background: transparent;
      color: #888;
      font-size: 24px;
      cursor: grab;
      padding: 8px;
      touch-action: none;
      user-select: none;
    }

    .subject-drag-handle:active {
      cursor: grabbing;
    }

    .subject-option.dragging {
      opacity: 0.4;
    }

    .subject-option.drag-over {
      border-top: 3px solid #e85d75;
    }

    .subject-reorder-message {
      color: #666;
      font-size: 13px;
      margin-bottom: 12px;
    }
  `;

  document.head.appendChild(style);
}

// ========================================
// ページ読み込み
// ========================================

document.addEventListener("DOMContentLoaded", async () => {
  try {
    const user = await getUser();

    if (!user) {
      alert("先に設定画面で学年を登録してください。");
      return;
    }

    currentGrade = user.grade;

    addSubjectReorderStyles();

    document.getElementById("gradeTitle").textContent =
      `${currentGrade}の教科・科目`;

    // 検索
    document.getElementById("subjectSearch")
      .addEventListener("input", displaySubjects);

    // カテゴリ絞り込み
    document.getElementById("categoryFilter")
      .addEventListener("change", displaySubjects);

    // 登録・更新
    document.getElementById("addCustomSubjectButton")
      .addEventListener("click", saveSubjectFromForm);

    // 編集キャンセル
    document.getElementById("cancelEditButton")
      .addEventListener("click", cancelSubjectEdit);

    await loadSubjects();

  } catch (error) {
    console.error("教科設定の初期化に失敗しました:", error);
    alert("教科設定を読み込めませんでした。");
  }
});

// ========================================
// 教科一覧を読み込む
// ========================================

async function loadSubjects() {
  const subjects = await getSubjects();

  allSubjects = subjects.filter(subject =>
    subject.grade === currentGrade
  );

  // 並び順がない既存データは、現在の順番を使う
  allSubjects.forEach((subject, index) => {
    if (typeof subject.order !== "number") {
      subject.order = index;
    }
  });

  allSubjects.sort((a, b) => a.order - b.order);

  updateCategoryFilter();
  displaySubjects();
}

// ========================================
// カテゴリの選択肢を更新
// ========================================

function updateCategoryFilter() {
  const select = document.getElementById("categoryFilter");
  const selectedValue = select.value;

  const categories = [
    ...new Set(allSubjects.map(subject => subject.category))
  ].sort();

  select.innerHTML = "";

  const allOption = document.createElement("option");
  allOption.value = "all";
  allOption.textContent = "すべて";
  select.appendChild(allOption);

  categories.forEach(category => {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category;
    select.appendChild(option);
  });

  if (categories.includes(selectedValue)) {
    select.value = selectedValue;
  }
}

// ========================================
// 教科一覧を表示
// ========================================

function displaySubjects() {
  const container = document.getElementById("subjectContainer");

  const keyword = document.getElementById("subjectSearch")
    .value.trim().toLowerCase();

  const selectedCategory =
    document.getElementById("categoryFilter").value;

  container.innerHTML = "";

  const filteredSubjects = allSubjects.filter(subject => {
    const categoryMatches =
      selectedCategory === "all" ||
      subject.category === selectedCategory;

    const searchableText = [
      subject.category,
      subject.name,
      subject.officialName || "",
      ...(subject.aliases || [])
    ].join(" ").toLowerCase();

    return categoryMatches && searchableText.includes(keyword);
  });

  // カテゴリごとに分類
  const groups = new Map();

  filteredSubjects.forEach(subject => {
    if (!groups.has(subject.category)) {
      groups.set(subject.category, []);
    }

    groups.get(subject.category).push(subject);
  });

  // 検索中は並び替えを一時停止
  const canReorder = keyword === "";

  if (canReorder) {
    const hint = document.createElement("p");
    hint.className = "subject-reorder-message";
    hint.textContent =
      "右端の三本線をドラッグすると、同じカテゴリ内で順番を変更できます。";
    container.appendChild(hint);
  }

  groups.forEach((subjects, category) => {
    const card = document.createElement("section");
    card.className = "card subject-card";

    const heading = document.createElement("h2");
    heading.textContent = category;
    card.appendChild(heading);

    subjects.forEach(subject => {
      const item = document.createElement("div");
      item.className = "subject-option";
      item.dataset.subjectId = subject.id;
      item.dataset.category = subject.category;

      const information = document.createElement("div");
      information.className = "subject-information";

      const name = document.createElement("strong");
      name.textContent = subject.name;
      information.appendChild(name);

      if (subject.aliases && subject.aliases.length > 0) {
        const aliases = document.createElement("p");
        aliases.textContent =
          `別名：${subject.aliases.join("、")}`;
        information.appendChild(aliases);
      }

      const buttons = document.createElement("div");
      buttons.className = "subject-action-buttons";

      // 編集ボタン
      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.textContent = "編集";
      editButton.className = "subject-edit-button";

      editButton.addEventListener("click", () => {
        startSubjectEdit(subject);
      });

      // 削除ボタン
      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.textContent = "削除";
      deleteButton.className = "subject-delete-button";

      deleteButton.addEventListener("click", () => {
        removeSubject(subject);
      });

      buttons.append(editButton, deleteButton);

      // ドラッグ用の三本線
      const handle = document.createElement("button");
      handle.type = "button";
      handle.className = "subject-drag-handle";
      handle.textContent = "☰";
      handle.title = "ドラッグして並び替え";
      handle.setAttribute(
        "aria-label",
        `${subject.name}を並び替え`
      );

      if (canReorder) {
        item.draggable = true;

        item.addEventListener("dragstart", event => {
          item.classList.add("dragging");

          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", subject.id);
        });

        item.addEventListener("dragend", () => {
          item.classList.remove("dragging");

          container.querySelectorAll(".drag-over").forEach(element => {
            element.classList.remove("drag-over");
          });
        });

        item.addEventListener("dragover", event => {
          event.preventDefault();

          const draggingItem =
            container.querySelector(".dragging");

          if (!draggingItem || draggingItem === item) {
            return;
          }

          // カテゴリをまたぐ移動は禁止
          if (
            draggingItem.dataset.category !==
            item.dataset.category
          ) {
            return;
          }

          item.classList.add("drag-over");
        });

        item.addEventListener("dragleave", () => {
          item.classList.remove("drag-over");
        });

        item.addEventListener("drop", async event => {
          event.preventDefault();
          item.classList.remove("drag-over");

          const draggedId =
            event.dataTransfer.getData("text/plain");

          if (!draggedId || draggedId === subject.id) {
            return;
          }

          await moveSubject(draggedId, subject.id);
        });

      } else {
        handle.disabled = true;
        handle.style.opacity = "0.3";
        item.draggable = false;
      }

      item.append(information, buttons, handle);
      card.appendChild(item);
    });

    container.appendChild(card);
  });

  document.getElementById("subjectResultCount").textContent =
    `表示中：${filteredSubjects.length}科目`;

  if (filteredSubjects.length === 0) {
    const message = document.createElement("p");

    message.textContent = allSubjects.length === 0
      ? "教科・科目はまだ登録されていません。"
      : "該当する教科・科目はありません。";

    container.appendChild(message);
  }
}

// ========================================
// 教科の並び替え
// ========================================

async function moveSubject(draggedId, targetId) {
  const draggedIndex = allSubjects.findIndex(
    subject => subject.id === draggedId
  );

  const targetIndex = allSubjects.findIndex(
    subject => subject.id === targetId
  );

  if (draggedIndex === -1 || targetIndex === -1) {
    return;
  }

  const draggedSubject = allSubjects[draggedIndex];
  const targetSubject = allSubjects[targetIndex];

  // カテゴリをまたぐ移動は禁止
  if (draggedSubject.category !== targetSubject.category) {
    return;
  }

  // 同じカテゴリの教科だけを取り出す
  const categorySubjects = allSubjects.filter(
    subject => subject.category === draggedSubject.category
  );

  const categoryDraggedIndex = categorySubjects.findIndex(
    subject => subject.id === draggedId
  );

  const categoryTargetIndex = categorySubjects.findIndex(
    subject => subject.id === targetId
  );

  // 配列から移動する教科を取り除く
  const movedSubject = categorySubjects.splice(
    categoryDraggedIndex,
    1
  )[0];

  // 移動先に挿入する
  categorySubjects.splice(
    categoryTargetIndex,
    0,
    movedSubject
  );

  // 元の一覧のカテゴリ内の位置に新しい順番を反映
  let categoryPosition = 0;

  allSubjects = allSubjects.map(subject => {
    if (subject.category === draggedSubject.category) {
      return categorySubjects[categoryPosition++];
    }

    return subject;
  });

  // 現在の学年の順番を更新
  allSubjects.forEach((subject, index) => {
    subject.order = index;
  });

  try {
    // 全学年の教科データを取得
    const allDatabaseSubjects = await getSubjects();

    // 現在の学年のデータだけ新しい順番に差し替える
    const updatedSubjects = allDatabaseSubjects.map(subject => {
      const updatedSubject = allSubjects.find(
        item => item.id === subject.id
      );

      return updatedSubject || subject;
    });

    // 全学年分をまとめて保存
    await saveSubjects(updatedSubjects);

    displaySubjects();

  } catch (error) {
    console.error("教科の並び替えに失敗しました:", error);

    alert("並び順を保存できませんでした。");

    // 保存に失敗した場合は元のデータを読み直す
    await loadSubjects();
  }
}

// ========================================
// フォームの入力内容を取得
// ========================================

function getSubjectFormData() {
  const category =
    document.getElementById("customCategory").value.trim();

  const name =
    document.getElementById("customSubjectName").value.trim();

  // 正式名称は表示名と同じものにする
  const officialName = name;

  const aliases =
    document.getElementById("customAliases").value
      .split(/[、,]/)
      .map(alias => alias.trim())
      .filter(alias => alias !== "");

  return {
    category,
    name,
    officialName,
    aliases
  };
}

// ========================================
// 教科を新規登録・編集保存
// ========================================

async function saveSubjectFromForm() {
  const message =
    document.getElementById("customSubjectMessage");

  const data = getSubjectFormData();

  if (!data.category || !data.name) {
    message.textContent =
      "教科分類と表示名を入力してください。";
    return;
  }

  // 同じ学年・分類・表示名の重複を確認
  const duplicate = allSubjects.some(subject =>
    subject.grade === currentGrade &&
    subject.category === data.category &&
    subject.name === data.name &&
    subject.id !== editingSubjectId
  );

  if (duplicate) {
    message.textContent =
      "同じ教科分類に同じ表示名が登録されています。";
    return;
  }

  try {
    let subject;

    if (editingSubjectId) {
      // 編集：既存IDと並び順を維持する
      const oldSubject = allSubjects.find(
        item => item.id === editingSubjectId
      );

      if (!oldSubject) {
        message.textContent =
          "編集対象の教科が見つかりません。";
        return;
      }

      subject = {
        ...oldSubject,
        category: data.category,
        name: data.name,
        officialName: data.officialName,
        aliases: data.aliases
      };

    } else {
      // 新規登録
      subject = {
        id: createSubjectId(),
        grade: currentGrade,
        category: data.category,
        name: data.name,
        officialName: data.officialName,
        aliases: data.aliases,
        custom: true,
        order: allSubjects.length
      };
    }

    await saveSubject(subject);

    message.textContent = editingSubjectId
      ? `「${data.name}」を更新しました。`
      : `「${data.name}」を登録しました。`;

    resetSubjectForm();
    await loadSubjects();

  } catch (error) {
    console.error("教科の保存に失敗しました:", error);
    message.textContent = "保存に失敗しました。";
  }
}

// ========================================
// 新しい教科IDを作成
// ========================================

function createSubjectId() {
  if (crypto.randomUUID) {
    return `subject-${crypto.randomUUID()}`;
  }

  return `subject-${Date.now()}-${Math.random()
    .toString(36).slice(2)}`;
}

// ========================================
// 教科の編集を開始
// ========================================

function startSubjectEdit(subject) {
  editingSubjectId = subject.id;

  document.getElementById("formTitle").textContent =
    "教科・科目を編集";

  document.getElementById("customCategory").value =
    subject.category;

  document.getElementById("customSubjectName").value =
    subject.name;

  document.getElementById("customAliases").value =
    (subject.aliases || []).join("、");

  document.getElementById("addCustomSubjectButton").textContent =
    "変更を保存";

  document.getElementById("cancelEditButton").hidden = false;

  document.getElementById("subjectForm").scrollIntoView({
    behavior: "smooth"
  });
}

// ========================================
// 編集をキャンセル
// ========================================

function cancelSubjectEdit() {
  resetSubjectForm();

  document.getElementById("customSubjectMessage").textContent =
    "編集をキャンセルしました。";
}

// ========================================
// フォームを初期状態に戻す
// ========================================

function resetSubjectForm() {
  editingSubjectId = null;

  document.getElementById("customCategory").value = "";
  document.getElementById("customSubjectName").value = "";
  document.getElementById("customAliases").value = "";

  document.getElementById("formTitle").textContent =
    "教科・科目を追加";

  document.getElementById("addCustomSubjectButton").textContent =
    "登録する";

  document.getElementById("cancelEditButton").hidden = true;
}

// ========================================
// 教科を削除
// ========================================

async function removeSubject(subject) {
  const confirmed = confirm(
    `「${subject.name}」を削除しますか？\n\n` +
    "時間割や持ち物設定で使用中の場合は削除できません。"
  );

  if (!confirmed) {
    return;
  }

  const message =
    document.getElementById("customSubjectMessage");

  try {
    await deleteSubjectIfUnused(subject.id);

    message.textContent =
      `「${subject.name}」を削除しました。`;

    if (editingSubjectId === subject.id) {
      resetSubjectForm();
    }

    await loadSubjects();

  } catch (error) {
    console.error("教科の削除に失敗しました:", error);

    message.textContent = error.message ||
      "削除に失敗しました。";
  }
}
