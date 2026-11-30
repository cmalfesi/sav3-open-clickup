import {exitSuggestion,SuggestionPluginKey,type SuggestionOptions} from "@tiptap/suggestion";

export type MentionItem = { id: string; label: string; canReadTask?: boolean };

/** Keep the popup inside the active dialog's focus and scroll boundary. */
export function createMentionSuggestion(
  getItems: () => MentionItem[],
  refreshItems?: () => Promise<MentionItem[]>,
): Omit<SuggestionOptions<MentionItem>, "editor"> {
  let directory: Promise<MentionItem[]> | undefined;
  return {
    char: "@",
    pluginKey: SuggestionPluginKey,
    floatingUi: {strategy: "fixed"},
    dismissOnOutsideClick: true,
    items: async ({query}) => {
      // Refresh on every opening, then filter locally while typing the name.
      directory ??= refreshItems ? refreshItems().catch(() => []) : Promise.resolve(getItems());
      return (await directory).filter(i => i.label.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
    },
    render: () => {
      let popup: HTMLDivElement | null = null;
      let editorElement: HTMLElement | null = null;
      let items: MentionItem[] = [];
      let selected = 0, loading = false;
      let command: ((item: MentionItem) => void) | null = null;
      let unmount: (() => void) | undefined;
      let escapeCapture: ((event: KeyboardEvent) => void) | undefined;
      const id = "cu-mentions-" + crypto.randomUUID();

      function highlight(index: number, scroll = false) {
        selected = index;
        popup?.querySelectorAll<HTMLButtonElement>("[role=option]").forEach((button, i) => {
          button.classList.toggle("is-active", i === selected);
          button.setAttribute("aria-selected", String(i === selected));
          if (i === selected && scroll && popup) {
            const top = button.offsetTop, bottom = top + button.offsetHeight;
            if (top < popup.scrollTop) popup.scrollTop = top;
            else if (bottom > popup.scrollTop + popup.clientHeight) popup.scrollTop = bottom - popup.clientHeight;
          }
        });
        if (items[selected]) editorElement?.setAttribute("aria-activedescendant", id + "-" + selected);
        else editorElement?.removeAttribute("aria-activedescendant");
      }
      function paint() {
        if (!popup) return;
        popup.replaceChildren();
        popup.setAttribute("aria-busy", String(loading));
        items.forEach((item, i) => {
          const button = document.createElement("button");
          button.type = "button";
          button.tabIndex = -1;
          button.id = id + "-" + i;
          const label = document.createElement('span');label.textContent = item.label;button.appendChild(label);
          if(item.canReadTask===false){
            const hint=document.createElement('span');hint.textContent='Sin acceso a esta tarea';hint.className='block text-xs text-cu-text-secondary';button.appendChild(hint);
            button.title='Podés mencionarlo, pero no recibirá una notificación ni podrá abrir la tarea hasta que un administrador le dé acceso.';
          }
          button.className = "cu-mention-item";
          button.setAttribute("role", "option");
          button.onmousedown = event => event.preventDefault(); // Retain the editor selection.
          button.onmousemove = () => highlight(i);
          button.onclick = () => command?.(item);
          popup!.appendChild(button);
        });
        if (!items.length) {
          const status = document.createElement("div");
          status.className = "cu-mention-status";
          status.setAttribute("role", "status");
          status.textContent = loading ? "Cargando personas…" : "No hay personas disponibles.";
          popup.appendChild(status);
        }
        highlight(selected);
      }
      function cleanup() {
        if (escapeCapture) window.removeEventListener("keydown", escapeCapture, true);
        escapeCapture = undefined;
        unmount?.();unmount = undefined;
        popup?.remove();popup = null;
        for (const attribute of ["aria-controls", "aria-activedescendant", "aria-expanded", "aria-autocomplete"]) editorElement?.removeAttribute(attribute);
        editorElement = null;
        directory = undefined;
      }
      return {
        onStart: props => {
          directory = undefined;
          items = props.items;command = props.command;selected = 0;loading = props.loading;
          editorElement = props.editor.view.dom;
          popup = document.createElement("div");
          popup.id = id;popup.className = "cu-mention-popup";
          popup.setAttribute("role", "listbox");
          popup.setAttribute("aria-label", "Personas para mencionar");
          (editorElement.closest('[role="dialog"]') ?? document.body).appendChild(popup);
          editorElement.setAttribute("aria-controls", id);
          editorElement.setAttribute("aria-expanded", "true");
          editorElement.setAttribute("aria-autocomplete", "list");
          paint();
          // Tiptap's managed positioning follows the caret, including transformed dialogs.
          unmount = props.mount(popup);
          // Radix handles Escape on document capture, before the editor receives it.
          // Handle just this editor's active suggestion on window capture first.
          escapeCapture = event => {
            if (event.key !== "Escape" || !(event.target instanceof Node) || (!editorElement?.contains(event.target) && !popup?.contains(event.target))) return;
            event.preventDefault();event.stopPropagation();exitSuggestion(props.editor.view);
          };
          window.addEventListener("keydown", escapeCapture, true);
        },
        onUpdate: props => {
          items = props.items;command = props.command;selected = 0;loading = props.loading;
          paint();
        },
        onKeyDown: props => {
          if (props.event.key === "Escape") {cleanup();exitSuggestion(props.view);return true;}
          if (props.event.key === "ArrowDown" || props.event.key === "ArrowUp") {
            if (!items.length) return loading;
            highlight((selected + (props.event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length, true);
            return true;
          }
          if (props.event.key === "Enter") {
            if (items[selected]) {command?.(items[selected]);return true;}
            return loading;
          }
          return false;
        },
        onExit: cleanup,
      };
    },
  };
}
