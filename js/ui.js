(function (Arcade) {
  const UI = {
    modalLayer: null,
    toastLayer: null,

    init() {
      this.modalLayer = document.getElementById("modal-layer");
      this.toastLayer = document.getElementById("toast-layer");
    },

    showToast(message, tone) {
      const toast = Arcade.utils.createElement("div", "toast");
      toast.textContent = message;
      if (tone === "danger") {
        toast.style.borderColor = "rgba(255, 111, 97, 0.3)";
      }
      this.toastLayer.appendChild(toast);
      window.setTimeout(function () {
        toast.remove();
      }, 2600);
    },

    showModal(config) {
      const layer = this.modalLayer;
      Arcade.utils.empty(layer);
      layer.classList.add("active");

      const card = Arcade.utils.createElement("div", "modal-card");
      const title = Arcade.utils.createElement("div");
      title.innerHTML = `<div class="eyebrow">${config.eyebrow || "Arcade"}</div><h3>${config.title}</h3>${config.description ? `<p>${config.description}</p>` : ""}`;
      card.appendChild(title);

      if (config.content) {
        card.appendChild(config.content);
      }

      const actions = Arcade.utils.createElement("div", "row-actions");
      (config.actions || []).forEach(function (action) {
        const button = Arcade.utils.createElement("button", action.primary ? "primary-button" : "ghost-button", action.label);
        button.addEventListener("click", function () {
          if (action.onClick) {
            action.onClick();
          }
          if (!action.keepOpen) {
            UI.closeModal();
          }
        });
        actions.appendChild(button);
      });
      card.appendChild(actions);
      layer.appendChild(card);

      layer.onclick = function (event) {
        if (event.target === layer && !config.blocking) {
          UI.closeModal();
        }
      };
    },

    closeModal() {
      this.modalLayer.classList.remove("active");
      Arcade.utils.empty(this.modalLayer);
    },

    confirm(config) {
      return new Promise(function (resolve) {
        UI.showModal({
          eyebrow: config.eyebrow || "Confirm",
          title: config.title,
          description: config.description,
          actions: [
            { label: config.cancelLabel || "Cancel", onClick: function () { resolve(false); } },
            { label: config.confirmLabel || "Confirm", primary: true, onClick: function () { resolve(true); } }
          ]
        });
      });
    },

    createEmptyState(title, text, buttonLabel, onClick) {
      const state = Arcade.utils.createElement("div", "empty-state");
      state.innerHTML = `<h3>${title}</h3><p>${text}</p>`;
      if (buttonLabel && onClick) {
        const button = Arcade.utils.createElement("button", "primary-button", buttonLabel);
        button.addEventListener("click", onClick);
        state.appendChild(button);
      }
      return state;
    },

    createToggleCard(label, description, checked, onChange) {
      const card = Arcade.utils.createElement("div", "setting-card");
      const row = Arcade.utils.createElement("div", "field-row");
      row.innerHTML = `<div><strong>${label}</strong><p>${description}</p></div>`;
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = checked;
      input.addEventListener("change", function () {
        onChange(input.checked);
      });
      row.appendChild(input);
      card.appendChild(row);
      return card;
    },

    createSelectCard(label, description, value, options, onChange) {
      const card = Arcade.utils.createElement("div", "setting-card");
      card.innerHTML = `<strong>${label}</strong><p>${description}</p>`;
      const input = document.createElement("select");
      options.forEach(function (option) {
        const element = document.createElement("option");
        element.value = option.value;
        element.textContent = option.label;
        element.selected = option.value === value;
        input.appendChild(element);
      });
      input.addEventListener("change", function () {
        onChange(input.value);
      });
      card.appendChild(input);
      return card;
    },

    createRangeCard(label, description, value, min, max, step, onChange, formatter) {
      const card = Arcade.utils.createElement("div", "setting-card");
      card.innerHTML = `<div class="field-row"><div><strong>${label}</strong><p>${description}</p></div><span class="setting-inline-value">${formatter ? formatter(value) : value}</span></div>`;
      const input = document.createElement("input");
      input.type = "range";
      input.min = min;
      input.max = max;
      input.step = step;
      input.value = value;
      input.addEventListener("input", function () {
        const nextValue = Number(input.value);
        card.querySelector(".setting-inline-value").textContent = formatter ? formatter(nextValue) : String(nextValue);
        onChange(nextValue);
      });
      card.appendChild(input);
      return card;
    }
  };

  Arcade.UI = UI;
}(window.OfflineArcade));
