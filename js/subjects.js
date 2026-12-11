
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

    .subject-category-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .subject-category-heading h2 {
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

    .subject-drag-handle:disabled {
      cursor: not-allowed;
    }

    .subject-option.dragging,
    .subject-card.dragging {
      opacity: 0.4;
    }

    .subject-option.drag-over {
      border-top: 3px solid #e85d75;
    }

    .subject-card.drag-over {
      outline: 3px solid #e85d75;
      outline-offset: 3px;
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

  // ------------------------------
  // 既存データのカテゴリ順を補完
  // ------------------------------

  const categoryOrders = new Map();

  allSubjects.forEach(subject => {
    if (!categoryOrders.has(subject.category)) {
      categoryOrders.set(
        subject.category,
        categoryOrders.size
      );
    }

    if (typeof subject.categoryOrder !== "number") {
      subject.categoryOrder =
        categoryOrders.get(subject.category);
    }
  });

  // ------------------------------
  // 既存データの科目順を補完
  // ------------------------------

  const subjectOrders = new Map();

  allSubjects.forEach(subject => {
    const category = subject.category;

    if (!subjectOrders.has(category)) {
      subjectOrders.set(category, 0);
    }

    if (typeof subject.order !== "number") {
      subject.order = subjectOrders.get(category);
    }

    subjectOrders.set(
      category,
      Math.max(
        subjectOrders.get(category),
        subject.order + 1
      )
    );
  });

  // ------------------------------
  // 並び順でソート
  // ------------------------------

  allSubjects.sort((a, b) => {
    if (a.categoryOrder !== b.categoryOrder) {
      return a.categoryOrder - b.categoryOrder;
    }

    return a.order - b.order;
  });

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
  ];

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

  // ------------------------------
  // 検索・絞り込み
  // ------------------------------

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

  // ------------------------------
  // カテゴリごとにまとめる
  // ------------------------------

  const groups = new Map();

  filteredSubjects.forEach(subject => {
    if (!groups.has(subject.category)) {
      groups.set(subject.category, []);
    }

    groups.get(subject.category).push(subject);
  });

  // 検索中は並び替えを無効にする
  const canReorder = keyword === "";

  if (canReorder) {
    const hint = document.createElement("p");
    hint.className = "subject-reorder-message";
    hint.textContent =
      "三本線をドラッグすると、カテゴリや科目の順番を変更できます。";
    container.appendChild(hint);
  }

  // ========================================
  // カテゴリごとの表示
  // ========================================

  groups.forEach((subjects, category) => {
    const card = document.createElement("section");
    card.className = "card subject-card";
    card.dataset.category = category;

    // ------------------------------
    // カテゴリ見出し
    // ------------------------------

    const heading = document.createElement("div");
    heading.className = "subject-category-heading";

    const title = document.createElement("h2");
    title.textContent = category;

    const categoryHandle = document.createElement("button");
    categoryHandle.type = "button";
    categoryHandle.className =
      "subject-drag-handle category-drag-handle";
    categoryHandle.textContent = "☰";
    categoryHandle.title = "ドラッグしてカテゴリを並び替え";
    categoryHandle.setAttribute(
      "aria-label",
      `${category}を並び替え`
    );

    heading.append(title, categoryHandle);
    card.appendChild(heading);

    // ========================================
    // 科目ごとの表示
    // ========================================

    subjects.forEach(subject => {
      const item = document.createElement("div");
      item.className = "subject-option";
      item.dataset.subjectId = subject.id;
      item.dataset.category = subject.category;

      // ------------------------------
      // 科目名・別名
      // ------------------------------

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

      // ------------------------------
      // 編集・削除ボタン
      // ------------------------------

      const buttons = document.createElement("div");
      buttons.className = "subject-action-buttons";

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.textContent = "編集";
      editButton.className = "subject-edit-button";

      editButton.addEventListener("click", () => {
        startSubjectEdit(subject);
      });

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.textContent = "削除";
      deleteButton.className = "subject-delete-button";

      deleteButton.addEventListener("click", () => {
        removeSubject(subject);
      });

      buttons.append(editButton, deleteButton);

      // ------------------------------
      // 科目のドラッグハンドル
      // ------------------------------

      const handle = document.createElement("button");
      handle.type = "button";
      handle.className = "subject-drag-handle";
      handle.textContent = "☰";
      handle.title = "ドラッグして科目を並び替え";
      handle.setAttribute(
        "aria-label",
        `${subject.name}を並び替え`
      );

      if (canReorder) {
        // 三本線からのみドラッグ開始
        handle.draggable = true;

        handle.addEventListener("dragstart", event => {
          event.stopPropagation();

          item.classList.add("dragging");

          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData(
            "application/x-subject",
            subject.id
          );
        });

        handle.addEventListener("dragend", () => {
          item.classList.remove("dragging");

          container.querySelectorAll(".drag-over")
            .forEach(element => {
              element.classList.remove("drag-over");
            });
        });

        // 科目の移動先
        item.addEventListener("dragover", event => {
          if (
            !event.dataTransfer.types.includes(
              "application/x-subject"
            )
          ) {
            return;
          }

          event.preventDefault();

          const draggingItem =
            container.querySelector(".subject-option.dragging");

          if (!draggingItem || draggingItem === item) return;

          if (
            draggingItem.dataset.category !==
            item.dataset.category
          ) {
            return;
          }

          item.classList.add("drag-over");
        });

        item.addEventListener("dragleave", event => {
          if (!item.contains(event.relatedTarget)) {
            item.classList.remove("drag-over");
          }
        });

        item.addEventListener("drop", async event => {
          // 科目のドラッグでなければ何もしない
          if (
            !event.dataTransfer.types.includes(
              "application/x-subject"
            )
          ) {
            return;
          }

          event.preventDefault();
          event.stopPropagation();

          item.classList.remove("drag-over");

          const draggedId =
            event.dataTransfer.getData("application/x-subject");

          if (!draggedId || draggedId === subject.id) return;

          await moveSubject(draggedId, subject.id);
        });

        // 科目の行自体からはドラッグできない
        item.draggable = false;

      } else {
        handle.disabled = true;
        handle.style.opacity = "0.3";
      }

      item.append(information, buttons, handle);
      card.appendChild(item);
    });

    // ========================================
    // カテゴリのドラッグ設定
    // ========================================

    if (canReorder) {
      // 三本線からのみドラッグ開始
      categoryHandle.draggable = true;

      categoryHandle.addEventListener("dragstart", event => {
        event.stopPropagation();

        card.classList.add("dragging");

        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData(
          "application/x-category",
          category
        );
      });

      categoryHandle.addEventListener("dragend", () => {
        card.classList.remove("dragging");

        container.querySelectorAll(".drag-over")
          .forEach(element => {
            element.classList.remove("drag-over");
          });
      });

      // カテゴリの移動先
      card.addEventListener("dragover", event => {
        if (
          !event.dataTransfer.types.includes(
            "application/x-category"
          )
        ) {
          return;
        }

        event.preventDefault();

        const draggingCard =
          container.querySelector(".subject-card.dragging");

        if (!draggingCard || draggingCard === card) return;

        card.classList.add("drag-over");
      });

      card.addEventListener("dragleave", event => {
        if (!card.contains(event.relatedTarget)) {
          card.classList.remove("drag-over");
        }
      });

      card.addEventListener("drop", async event => {
        // カテゴリのドラッグでなければ何もしない
        if (
          !event.dataTransfer.types.includes(
            "application/x-category"
          )
        ) {
          return;
        }

        event.preventDefault();
        event.stopPropagation();

        card.classList.remove("drag-over");

        const draggedCategory =
          event.dataTransfer.getData("application/x-category");

        if (!draggedCategory || draggedCategory === category) {
          return;
        }

        await moveCategory(draggedCategory, category);
      });

    } else {
      categoryHandle.disabled = true;
      categoryHandle.style.opacity = "0.3";
    }

    container.appendChild(card);
  });

  // ------------------------------
  // 表示件数
  // ------------------------------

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
// 並び順をデータベースに保存
// ========================================

async function saveCurrentGradeOrder() {
  // 全学年の科目を取得
  const allDatabaseSubjects = await getSubjects();

  // 現在の学年だけ並び順を更新する
  const updatedSubjects = allDatabaseSubjects.map(subject => {
    const updatedSubject = allSubjects.find(
      item => item.id === subject.id
    );

    return updatedSubject || subject;
  });

  // 他学年のデータも含めて保存
  await saveSubjects(updatedSubjects);
}

// ========================================
// 科目の並び替え
// ========================================

async function moveSubject(draggedId, targetId) {
  const draggedSubject = allSubjects.find(
    subject => subject.id === draggedId
  );

  const targetSubject = allSubjects.find(
    subject => subject.id === targetId
  );

  if (
    !draggedSubject ||
    !targetSubject ||
    draggedSubject.category !== targetSubject.category
  ) {
    return;
  }

  // 同じカテゴリの科目だけを取り出す
  const categorySubjects = allSubjects
    .filter(subject =>
      subject.category === draggedSubject.category
    )
    .sort((a, b) => a.order - b.order);

  const fromIndex = categorySubjects.findIndex(
    subject => subject.id === draggedId
  );

  const toIndex = categorySubjects.findIndex(
    subject => subject.id === targetId
  );

  if (fromIndex === -1 || toIndex === -1) return;

  // 配列内で移動
  const [movedSubject] = categorySubjects.splice(fromIndex, 1);
  categorySubjects.splice(toIndex, 0, movedSubject);

  // 新しい順番を設定
  categorySubjects.forEach((subject, index) => {
    subject.order = index;
  });

  try {
    await saveCurrentGradeOrder();
    await loadSubjects();

  } catch (error) {
    console.error("科目の並び替えに失敗しました:", error);
    alert("並び順を保存できませんでした。");
    await loadSubjects();
  }
}

// ========================================
// カテゴリの並び替え
// ========================================

async function moveCategory(draggedCategory, targetCategory) {
  const categories = [
    ...new Set(allSubjects.map(subject => subject.category))
  ];

  const fromIndex = categories.indexOf(draggedCategory);
  const toIndex = categories.indexOf(targetCategory);

  if (fromIndex === -1 || toIndex === -1) return;

  // カテゴリを移動
  const [movedCategory] = categories.splice(fromIndex, 1);
  categories.splice(toIndex, 0, movedCategory);

  // 新しいカテゴリ順を設定
  categories.forEach((category, index) => {
    allSubjects
      .filter(subject => subject.category === category)
      .forEach(subject => {
        subject.categoryOrder = index;
      });
  });

  try {
    await saveCurrentGradeOrder();
    await loadSubjects();

  } catch (error) {
    console.error("カテゴリの並び替えに失敗しました:", error);
    alert("カテゴリの並び順を保存できませんでした。");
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
      // ------------------------------
      // 編集
      // ------------------------------

      const oldSubject = allSubjects.find(
        item => item.id === editingSubjectId
      );

      if (!oldSubject) {
        message.textContent =
          "編集対象の教科が見つかりません。";
        return;
      }

      const categoryChanged =
        oldSubject.category !== data.category;

      let categoryOrder = oldSubject.categoryOrder;
      let order = oldSubject.order;

      if (categoryChanged) {
        // 変更先カテゴリがすでにあるか確認
        const destinationSubjects = allSubjects.filter(
          item => item.category === data.category
        );

        if (destinationSubjects.length > 0) {
          // 既存カテゴリの末尾に追加
          categoryOrder =
            destinationSubjects[0].categoryOrder;

          order = Math.max(
            ...destinationSubjects.map(item => item.order)
          ) + 1;

        } else {
          // 新しいカテゴリなら最後に追加
          categoryOrder = Math.max(
            -1,
            ...allSubjects.map(item => item.categoryOrder)
          ) + 1;

          order = 0;
        }
      }

      subject = {
        ...oldSubject,
        category: data.category,
        categoryOrder,
        order,
        name: data.name,
        officialName: data.officialName,
        aliases: data.aliases
      };

    } else {
      // ------------------------------
      // 新規登録
      // ------------------------------

      const destinationSubjects = allSubjects.filter(
        item => item.category === data.category
      );

      let categoryOrder;
      let order;

      if (destinationSubjects.length > 0) {
        // 既存カテゴリの末尾
        categoryOrder =
          destinationSubjects[0].categoryOrder;

        order = Math.max(
          ...destinationSubjects.map(item => item.order)
        ) + 1;

      } else {
        // 新しいカテゴリは最後
        categoryOrder = Math.max(
          -1,
          ...allSubjects.map(item => item.categoryOrder)
        ) + 1;

        order = 0;
      }

      subject = {
        id: createSubjectId(),
        grade: currentGrade,
        category: data.category,
        categoryOrder,
        name: data.name,
        officialName: data.officialName,
        aliases: data.aliases,
        custom: true,
        order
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
