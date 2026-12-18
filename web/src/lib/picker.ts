// The fighter picker shared by the home page and /groups/.
import type { GroupProfile, IndexEntry } from "./data";
import { esc } from "./format";
import { search, type Searchable } from "./search";

const $ = <T extends HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;

const KIND_TITLES: [GroupProfile["kind"], string][] = [
  ["division", "Division"],
  ["archetype", "Archetype"],
  ["discipline", "Discipline"],
  ["belt", "Belt"],
];

/** Categories tab of /groups/ (spec §15.1 #5): `load` fetches the profiles when the tab opens, `choose` adds one. */
export interface CategoryTab {
  load: () => Promise<GroupProfile[]>;
  choose: (g: GroupProfile) => void;
}

/** Wires one .pick block (gender and division filters, search box, suggestions) to `choose`. Shared by the home page and /groups/.
 *  With `cats` and the Fighters | Categories tabs in the markup, the same box also searches categories. */
export function setupPicker(
  side: string,
  items: Searchable[],
  choose: (side: string, slug: string) => void,
  cats?: CategoryTab,
): void {
  const root = $(`.pick[data-side="${side}"]`);
  const input = $<HTMLInputElement>(".combo__input", root);
  const list = $<HTMLUListElement>(".combo__list", root);
  const ddValue = (k: string) => root.querySelector<HTMLElement>(`[data-dd="${k}"]`)!.dataset.value ?? "";
  let results: IndexEntry[] = [];
  let active = -1;
  const tabRoot = root.parentElement!; // the tabs sit just above .pick
  let mode: "fighters" | "categories" = "fighters";
  let catList: GroupProfile[] | "failed" | null = null; // null: not asked yet or still loading
  let catResults: GroupProfile[] = [];

  const optionId = (i: number) => `opt-${side}-${i}`;

  function openCategories(): void {
    const q = input.value.trim().toLowerCase();
    catResults = [];
    let html: string;
    if (catList === "failed") html = `<li class="opt--none" role="presentation">Categories could not load</li>`;
    else if (!catList) html = `<li class="opt--none" role="presentation">Loading categories…</li>`;
    else {
      const all = catList;
      const parts: string[] = [];
      for (const [kind, title] of KIND_TITLES) {
        const hit = all.filter((g) => g.kind === kind && (!q || g.label.toLowerCase().includes(q) || g.initials.toLowerCase() === q));
        if (!hit.length) continue;
        parts.push(`<li class="dd__group" role="presentation">${title}</li>`);
        for (const g of hit) {
          parts.push(
            `<li id="${optionId(catResults.length)}" role="option" aria-selected="false" data-id="${esc(g.id)}">
              <span class="opt__name">${esc(g.label)}</span><span class="opt__meta">${g.n} fighters</span></li>`,
          );
          catResults.push(g);
        }
      }
      html = parts.length ? parts.join("") : `<li class="opt--none" role="presentation">No category matches “${esc(input.value)}”</li>`;
    }
    active = catResults.length ? 0 : -1;
    list.innerHTML = html;
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    sync();
  }

  function open(): void {
    if (mode === "categories") return openCategories();
    results = search(items, input.value, { gender: ddValue("gender") as "" | "M" | "F", division: ddValue("division") });
    active = results.length ? 0 : -1;
    list.innerHTML = results.length
      ? results
          .map(
            (e, i) =>
              `<li id="${optionId(i)}" role="option" aria-selected="${i === active}" data-slug="${e.slug}">
                <span class="opt__name">${esc(e.name)}</span>
                <span class="opt__meta">${[e.weight_class, e.record].filter(Boolean).map((x) => esc(x!)).join(" · ")}</span>
              </li>`,
          )
          .join("")
      : `<li class="opt--none" role="presentation">No fighter matches “${esc(input.value)}”${
          ddValue("gender") || ddValue("division") ? " with these filters" : ""
        }</li>`;
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    sync();
  }

  function close(): void {
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }

  function sync(): void {
    list.querySelectorAll<HTMLLIElement>("[role=option]").forEach((li, i) => {
      li.setAttribute("aria-selected", String(i === active));
      if (i === active) li.scrollIntoView({ block: "nearest" });
    });
    if (active >= 0) input.setAttribute("aria-activedescendant", optionId(active));
    else input.removeAttribute("aria-activedescendant");
  }

  function pick(i: number): void {
    if (mode === "categories") {
      const g = catResults[i];
      if (!g) return;
      input.value = "";
      close();
      cats?.choose(g);
      return;
    }
    const entry = results[i];
    if (!entry) return;
    input.value = "";
    close();
    choose(side, entry.slug);
  }

  function setMode(next: "fighters" | "categories"): void {
    if (next === mode) return;
    mode = next;
    root.dataset.mode = next;
    tabRoot.querySelectorAll<HTMLElement>(".pick__tab").forEach((t) => {
      const on = t.dataset.tab === next;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
    });
    input.value = "";
    input.placeholder = next === "categories" ? "Add category" : input.dataset.placeholder!;
    input.setAttribute("aria-label", next === "categories" ? "Search a category" : "Search a fighter");
    close();
    if (next === "categories" && !catList && cats) {
      cats.load().then(
        (l) => {
          catList = l;
          if (mode === "categories" && !list.hidden) open();
        },
        () => {
          catList = "failed";
          if (mode === "categories") open();
        },
      );
    }
  }
  const tabs = [...tabRoot.querySelectorAll<HTMLButtonElement>(".pick__tab")];
  if (cats) {
    input.dataset.placeholder = input.placeholder;
    tabs.forEach((tab, i) => {
      tab.addEventListener("click", () => {
        setMode(tab.dataset.tab as typeof mode);
        input.focus();
        open();
      });
      tab.addEventListener("keydown", (ev) => {
        if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
        ev.preventDefault();
        const to = tabs[(i + (ev.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length];
        setMode(to.dataset.tab as typeof mode);
        to.focus();
      });
    });
  }

  input.addEventListener("input", open);
  input.addEventListener("click", () => (list.hidden ? open() : undefined));
  input.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      if (list.hidden) return open();
      const n = mode === "categories" ? catResults.length : results.length;
      if (!n) return;
      active = (active + (ev.key === "ArrowDown" ? 1 : -1) + n) % n;
      sync();
    } else if (ev.key === "Enter") {
      if (!list.hidden && active >= 0) {
        ev.preventDefault();
        pick(active);
      }
    } else if (ev.key === "Escape") {
      if (!list.hidden) {
        ev.preventDefault();
        close();
      }
    }
  });
  input.addEventListener("blur", () => {
    // Let a click on an option land first.
    setTimeout(close, 120);
  });
  list.addEventListener("mousedown", (ev) => ev.preventDefault());
  list.addEventListener("click", (ev) => {
    const li = (ev.target as HTMLElement).closest<HTMLLIElement>("[role=option]");
    if (li) pick(Number(li.id.split("-").pop()));
  });
  // The filters narrow the suggestions; the magnifier lists the fighters that match them.
  root.querySelectorAll<HTMLElement>(".dd").forEach((dd) => {
    const btn = dd.querySelector<HTMLButtonElement>(".dd__btn")!;
    const menu = dd.querySelector<HTMLElement>(".dd__menu")!;
    const set = (openIt: boolean) => {
      menu.hidden = !openIt;
      btn.setAttribute("aria-expanded", String(openIt));
      if (openIt) menu.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
    };
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      set(menu.hidden);
    });
    menu.addEventListener("click", (ev) => {
      const opt = (ev.target as HTMLElement).closest<HTMLElement>("[data-v]");
      if (!opt) return;
      dd.dataset.value = opt.dataset.v ?? "";
      menu.querySelectorAll("[data-v]").forEach((o) => o.setAttribute("aria-selected", String(o === opt)));
      btn.querySelector("span")!.textContent = opt.textContent;
      set(false);
      input.focus();
      open();
    });
    menu.addEventListener("keydown", (ev) => {
      const opts = [...menu.querySelectorAll<HTMLElement>("[data-v]")];
      const i = opts.indexOf(document.activeElement as HTMLElement);
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        opts[(i + (ev.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length]?.focus();
      } else if (ev.key === "Escape") {
        set(false);
        btn.focus();
      }
    });
    document.addEventListener("click", (ev) => {
      if (!menu.hidden && !dd.contains(ev.target as Node)) set(false);
    });
  });
  root.querySelector(".pick__go")!.addEventListener("click", () => {
    input.focus();
    open();
  });
}
