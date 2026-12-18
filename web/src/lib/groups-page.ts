// Client script of /groups/: list in the URL (?f=), picker, legend, radar and table (docs/spec.md §11.1 #3).
import { loadFighter, loadGroups, loadIndex, type Fighter, type GroupProfile, type IndexEntry } from "./data";
import { disposeCharts, drawCharts, drawGroupRadar, highlightGroupPoly, syncBlockFromUrl } from "./charts";
import { setupFightDialog } from "./dialog";
import { esc, DASH } from "./format";
import { BIG_GROUP, MIN_GROUP, NOTE_DIV_AVG, NOTE_FEW, groupColor, NOTE_CATEGORIES, isGroup, type Member, bestPerRow, isCategoryId, groupPcts, groupPopulation, groupQuery, parseGroup } from "./groups";
import { fitBadges } from "./fit";
import { setupPicker } from "./picker";
import { METRICS, RAW, badges, championMark, portrait, recordText } from "./render";
import { prepare } from "./search";
import { initTools } from "./tools";
import { settings } from "./settings";

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const NO_DATA = "fewer than 3 UFC fights or missing career stats";

export async function boot(): Promise<void> {
  initTools({ group: () => null });
  setupFightDialog();
  let index: IndexEntry[];
  try {
    index = await loadIndex();
  } catch {
    $("#g-notes").innerHTML = `<li class="warn">Fighter list could not load. Reload the page to try again.</li>`;
    return;
  }
  const bySlug = new Map(index.map((e) => [e.slug, e]));
  // Categories load only when the URL names one (spec §15.1 #2); a failed load drops them with a notice.
  let groups = new Map<string, GroupProfile>();
  const parse = async () => {
    let raw = new URLSearchParams(location.search).get("f");
    let failed = false;
    if (raw?.split(",").some((p) => isCategoryId(p.trim()))) {
      try {
        groups = new Map((await loadGroups()).map((g) => [g.id, g]));
      } catch {
        failed = true;
        raw = raw.split(",").filter((p) => !isCategoryId(p.trim())).join(",");
      }
    }
    const u = parseGroup(raw, (s) => bySlug.has(s), (id) => groups.has(id));
    if (failed) u.notes.unshift(NOTE_CATEGORIES);
    return u;
  };
  let state = await parse();
  // Clean URL: the shown list is the canonical one (duplicates, unknown and extra slugs dropped); the notices stay on screen.
  const query = (slugs: string[]) => groupQuery(slugs, new URLSearchParams(location.search));
  if (location.search !== query(state.slugs)) history.replaceState(null, "", `${location.pathname}${query(state.slugs)}`);
  let transient: string[] = [];
  let renderId = 0;
  let openCat: string | null = null; // category whose members panel is open (spec §15.1 #9)

  // Fighter files load 8 at a time; above 15 a progress notice shows; a newer render stops the queue (spec §15.1 #12).
  async function loadMembers(id: number, slugs: string[]): Promise<(Fighter | GroupProfile)[] | null> {
    const out: (Fighter | GroupProfile)[] = new Array(slugs.length);
    const todo = slugs.flatMap((s, i) => (isCategoryId(s) ? ((out[i] = groups.get(s)!), []) : [i]));
    const total = todo.length;
    let next = 0, done = 0, failed = false;
    const progress = () => {
      if (total > 15 && id === renderId) $("#g-notes").innerHTML = `<li class="warn">Loading ${done} / ${total} fighters</li>`;
    };
    progress();
    const worker = async () => {
      while (next < total && !failed && id === renderId) {
        const i = todo[next++];
        try {
          out[i] = await loadFighter(slugs[i]);
        } catch {
          failed = true;
          return;
        }
        done++;
        progress();
      }
    };
    await Promise.all(Array.from({ length: Math.min(8, total) }, worker));
    if (id !== renderId) return null;
    if (failed) {
      $("#g-notes").innerHTML = `<li class="warn">A fighter could not load. Check your connection and try again.</li>`;
      return null;
    }
    return out;
  }

  async function render(): Promise<void> {
    const id = ++renderId;
    // A lone category is compared as its own fighters, in the order of `members` (spec §15.1 #10); the card stays the category's.
    const lone = state.slugs.length === 1 && isCategoryId(state.slugs[0]) ? groups.get(state.slugs[0]) : undefined;
    const cardMs = await loadMembers(id, lone ? [] : state.slugs);
    if (!cardMs || id !== renderId) return;
    const ms: Member[] = lone ? ((await loadMembers(id, lone.members.map((m) => index[m]).filter(Boolean).map((e) => e.slug))) ?? []) : cardMs;
    if (id !== renderId) return;
    const cards0: Member[] = lone ? [lone] : cardMs;
    const colorOf = new Map(ms.map((m, i) => [m, groupColor(i)]));
    if (lone) colorOf.set(lone, groupColor(0));
    const ready = ms.length >= MIN_GROUP;
    const { pop, division } = groupPopulation(ms, settings().base === "global");
    const pcts = ms.map((m) => groupPcts(m, pop));
    const color = (i: number) => colorOf.get(ms[i])!;
    const nameOf = (m: Member) => (isGroup(m) ? m.label : m.name);
    // Same criterion for cards and radar: the number of polygons drawn.
    const big = pcts.filter(Boolean).length >= BIG_GROUP;
    $("#g-legend").classList.toggle("grp__cards--compact", big);
    const notes = [...state.notes, ...transient];
    if (!ready && !notes.includes(NOTE_FEW)) notes.push(NOTE_FEW);
    $("#g-notes").innerHTML = notes.map((n) => `<li class="warn">${esc(n)}</li>`).join("");
    const radarNote = $("#g-radarnote");
    radarNote.hidden = !lone;
    radarNote.textContent = lone ? `Showing the ${ms.length} fighters of ${lone.label}` : "";
    const tnote = $("#g-tnote");
    const showAvg = pop === "division" && ms.some(isGroup);
    tnote.hidden = !showAvg;
    tnote.textContent = showAvg ? NOTE_DIV_AVG : "";

    // Fighter cards (same card as the directory, tinted with the fighter's group colour); empty slots up to two
    $("#g-pop").textContent = !ms.length ? "" : division ? `Percentiles vs ${division}` : "Percentiles vs all fighters";
    const stat = (v: number | null | undefined, d: number, suffix = "") => (v == null ? DASH : `${v.toFixed(d)}${suffix}`);
    const finish = (f: Fighter) => {
      const wins = Object.values(f.wins_by).reduce((a, b) => a + b, 0);
      return wins ? ((f.wins_by["KO/TKO"] + f.wins_by.SUB) / wins) * 100 : null;
    };
    const catCard = (g: GroupProfile) => `<li class="dcard panel grp__card grp__card--cat" data-accent="none" style="--solo:${colorOf.get(g)}" aria-label="${esc(g.label)}" data-poly="${esc(g.label)}">
          <div class="id--square dcard__photo"><div class="portrait grp__initials" aria-hidden="true"><span>${esc(g.initials)}</span></div></div>
          <button type="button" class="grp__rm" data-slug="${g.id}" aria-label="Remove ${esc(g.label)} from the group"><span aria-hidden="true">×</span></button>
          <div class="dcard__body">
            <h3 class="dcard__name">${esc(g.label)}</h3>
            <p class="dcard__sub"><span>${g.n} fighters</span></p>
            <button type="button" class="ghost ghost--sm grp__more" data-cat="${esc(g.id)}" aria-expanded="${openCat === g.id}" aria-controls="g-members">${openCat === g.id ? "Hide fighters" : `See ${g.n} fighters`}</button>
            <dl class="dcard__stats">
              <div><dt>SLpM</dt><dd>${stat(g.sl, 2)}</dd></div>
              <div><dt>TDAvg</dt><dd>${stat(g.td, 2)}</dd></div>
              <div><dt>Finish</dt><dd>${stat(g.finish, 0, "%")}</dd></div>
            </dl>
          </div>
        </li>`;
    const cards = cards0.map((m) =>
      "kind" in m
        ? catCard(m)
        : big
        ? ((f) => `<li class="grp__chip" data-poly="${esc(f.name)}" style="--gc:${colorOf.get(f)}"><i class="grp__dot" aria-hidden="true"></i>
          <span class="grp__chipwho"><a href="/fighters/${esc(f.slug)}/">${esc(f.name)}</a><span>${esc(recordText(f))}</span></span>
          <button type="button" class="grp__rm" data-slug="${f.slug}" aria-label="Remove ${esc(f.name)} from the group"><span aria-hidden="true">×</span></button></li>`)(m)
        : ((f) => `<li class="dcard panel grp__card" data-poly="${esc(f.name)}" data-accent="none" style="--solo:${colorOf.get(f)}" aria-label="${esc(f.name)}">
          <div class="id--square dcard__photo">${portrait(f)}${championMark(f)}</div>
          <button type="button" class="grp__rm" data-slug="${f.slug}" aria-label="Remove ${esc(f.name)} from the group"><span aria-hidden="true">×</span></button>
          <div class="dcard__body">
            <h3 class="dcard__name"><a href="/fighters/${esc(f.slug)}/">${esc(f.name)}</a></h3>
            <p class="dcard__sub"><span>${esc(f.weight_class ?? "No division")}</span><span class="dcard__rec">${esc(recordText(f))}</span></p>
            ${badges(f, true, true)}
            ${f.percentiles ? "" : `<span class="nodata">No data · ${NO_DATA}</span>`}
            <dl class="dcard__stats">
              <div><dt>SLpM</dt><dd>${stat(f.career?.slpm, 2)}</dd></div>
              <div><dt>TDAvg</dt><dd>${stat(f.career?.td_avg, 2)}</dd></div>
              <div><dt>Finish</dt><dd>${stat(finish(f), 0, "%")}</dd></div>
            </dl>
          </div>
        </li>`)(m),
    );
    for (let i = cards0.length; i < MIN_GROUP && !lone; i++) cards.push(`<li class="grp__slot" aria-hidden="true">Add a fighter</li>`);
    $("#g-legend").innerHTML = cards.join("");
    fitBadges($("#g-legend"));
    if (openCat && !state.slugs.includes(openCat)) closeMembers(false); // the category left the group

    // Radar: one polygon per fighter with data; empty web below 2 fighters
    const radar = $("#g-radar");
    drawGroupRadar(
      radar,
      ready ? ms.flatMap((f, i) => (pcts[i] ? [{ name: nameOf(f), color: color(i), values: METRICS.map(([m]) => pcts[i]![m]) }] : [])) : [],
    );
    radar.setAttribute("aria-label", ready ? `Radar of the eight style percentiles for ${ms.map(nameOf).join(", ")}` : "Empty radar: add at least 2 fighters");

    // Chart block (needs two fighters; the dialog opens from a point in the fighter's colour)
    // Below two fighters the block stays as a skeleton: empty charts, controls off.
    const block = $("#g-charts");
    block.classList.toggle("is-skel", !ready);
    block.inert = !ready;
    if (ready) drawCharts($("#app"), ms.map((f, i) => ({ f, color: color(i) })), ms.map(() => "solo"));
    else disposeCharts(block);

    // Table
    const panel = $("#g-table-panel");
    panel.classList.toggle("is-skel", !ready);
    if (!ready) {
      const names = Array.from({ length: MIN_GROUP }, (_, i) => (ms[i] ? nameOf(ms[i]) : undefined));
      const head = names.map((n) => `<th scope="col">${n ? esc(n) : '<span class="skel skel--name"></span>'}</th>`).join("");
      const cell = `<td><span class="skel"></span><span class="grp__bar"></span></td>`.repeat(MIN_GROUP);
      const rows = METRICS.map(([, label]) => `<tr><th scope="row">${label}</th>${cell}</tr>`).join("");
      $("#g-table").innerHTML = `<caption class="sr">Empty metrics table: add at least 2 fighters</caption><thead><tr><th scope="col"><span class="sr">Metric</span></th>${head}</tr></thead><tbody>${rows}</tbody>`;
    } else {
      const best = bestPerRow(pcts, METRICS.map(([m]) => m));
      const head = ms.map((f, i) => `<th scope="col" data-poly="${esc(nameOf(f))}" style="--gc:${color(i)}"><span class="grp__dot" aria-hidden="true"></span>${esc(nameOf(f))}${isGroup(f) ? '<span class="grp__avg">avg</span>' : ""}</th>`).join("");
      const rows = METRICS.map(([m, label]) => {
        const cells = ms
          .map((f, i) => {
            const p = pcts[i];
            if (!p) return `<td class="nodata" data-poly="${esc(nameOf(f))}" style="--gc:${color(i)}">No data</td>`;
            const top = best[m][i];
            const v = f.career ? RAW[m](f.career[m]) : DASH; // a category carries the mean of its members
            return `<td data-poly="${esc(nameOf(f))}" style="--gc:${color(i)}"${top ? ' class="is-best"' : ""}>
              <span class="grp__val">${top ? '<i class="grp__pt" aria-hidden="true"></i>' : ""}${v}${top ? '<span class="sr"> (best in row)</span>' : ""}</span>
              <span class="grp__pct">P${Math.round(p[m])}</span>
              <span class="grp__bar" aria-hidden="true"><i style="width:${Math.round(p[m])}%"></i></span></td>`;
          })
          .join("");
        return `<tr><th scope="row">${label}</th>${cells}</tr>`;
      }).join("");
      $("#g-table").innerHTML = `<caption class="sr">Style metrics for ${ms.length} ${lone ? "fighters" : "members"}: real value and percentile</caption><thead><tr><th scope="col"><span class="sr">Metric</span></th>${head}</tr></thead><tbody>${rows}</tbody>`;
    }
    const names = cards0.map(nameOf);
    document.title = !ms.length ? "Groups · UFC Fighter Compare"
      : names.length <= 4 ? `${names.join(" · ")} · UFC Fighter Compare`
      : `${names.slice(0, 3).join(" · ")} + ${names.length - 3} more · UFC Fighter Compare`;
  }

  function commit(slugs: string[], note: string[] = []): Promise<void> {
    state = { slugs, notes: [] };
    transient = note;
    history.pushState(null, "", `${location.pathname}${query(slugs)}`);
    return render();
  }

  // A fighter slug or a category id: same rules for both (duplicate, full, announcement).
  const add = (id: string, name: string) => {
    if (state.slugs.includes(id)) {
      transient = [`${name} is already in the group`];
      void render();
    } else {
      void commit([...state.slugs, id]);
      $("#live").textContent = `${name} added to the group.`;
    }
  };
  setupPicker(
    "g",
    prepare(index),
    (_side, slug) => add(slug, bySlug.get(slug)?.name ?? slug),
    {
      load: loadGroups,
      choose: (g) => {
        groups.set(g.id, g);
        add(g.id, g.label);
      },
    },
  );

  // Members panel: one at a time, under the cards, outside #g-legend so a render (an Add from here) leaves it untouched.
  const panel = $("#g-members");
  const BATCH = 60;
  let rows: IndexEntry[] = [];
  let paintId = 0;
  const row = (e: IndexEntry) =>
    `<li class="grp__mrow" data-poly="${esc(e.name)}"><span class="grp__mwho"><b>${esc(e.name)}</b><span>${esc(e.weight_class ?? "No division")} · ${esc(e.record)}</span></span>
      <span class="grp__mact"><button type="button" class="ghost" data-add="${esc(e.slug)}" aria-label="Add ${esc(e.name)} to the group">Add</button>
      <a class="ghost" href="/fighters/${esc(e.slug)}/" aria-label="Open ${esc(e.name)}'s profile">Profile</a></span></li>`;
  function paintMembers(): void {
    const id = ++paintId;
    const q = $<HTMLInputElement>(".grp__mfilter").value.trim().toLowerCase();
    const shown = q ? rows.filter((e) => e.name.toLowerCase().includes(q)) : rows;
    const list = $<HTMLUListElement>(".grp__mlist");
    list.innerHTML = "";
    $(".grp__mcount").textContent = q ? `${shown.length} of ${rows.length} fighters` : `${rows.length} fighters`;
    if (!shown.length) list.innerHTML = `<li class="opt--none">No fighter matches “${esc(q)}”</li>`;
    let i = 0;
    const step = () => {
      if (id !== paintId) return;
      list.insertAdjacentHTML("beforeend", shown.slice(i, i + BATCH).map(row).join(""));
      i += BATCH;
      if (i < shown.length) requestAnimationFrame(step);
    };
    step();
  }
  function openMembers(g: GroupProfile): void {
    openCat = g.id;
    rows = g.members.map((m) => index[m]).filter(Boolean);
    panel.innerHTML = `<div class="panel__head"><h3>${esc(g.label)}: fighters by index</h3><span class="panel__aside grp__mcount" aria-live="polite"></span></div>
      <button type="button" class="ghost grp__all">Add all ${rows.length} fighters</button>
      <input type="search" class="grp__mfilter" placeholder="Filter by name" aria-label="Filter ${esc(g.label)} fighters by name" autocomplete="off" spellcheck="false" />
      <ul class="grp__mlist"></ul>`;
    panel.className = "panel grp__members";
    panel.hidden = false;
    paintMembers();
    $<HTMLInputElement>(".grp__mfilter").focus();
  }
  function closeMembers(toButton: boolean): void {
    const id = openCat;
    openCat = null;
    paintId++;
    panel.hidden = true;
    panel.innerHTML = "";
    document.querySelectorAll<HTMLButtonElement>(".grp__more").forEach((b) => {
      b.setAttribute("aria-expanded", "false");
      b.textContent = `See ${groups.get(b.dataset.cat!)?.n ?? ""} fighters`;
    });
    if (toButton && id) document.querySelector<HTMLButtonElement>(`.grp__more[data-cat="${id}"]`)?.focus();
  }
  $("#g-legend").addEventListener("click", (ev) => {
    const more = (ev.target as HTMLElement).closest<HTMLButtonElement>(".grp__more");
    if (!more) return;
    const was = openCat;
    if (was) closeMembers(false);
    if (was === more.dataset.cat) return;
    const g = groups.get(more.dataset.cat!);
    if (!g) return;
    more.setAttribute("aria-expanded", "true");
    more.textContent = "Hide fighters";
    openMembers(g);
  });
  panel.addEventListener("input", (ev) => {
    if ((ev.target as HTMLElement).classList.contains("grp__mfilter")) paintMembers();
  });
  panel.addEventListener("click", (ev) => {
    if ((ev.target as HTMLElement).closest(".grp__all")) {
      const have = new Set(state.slugs);
      const fresh = rows.filter((e) => !have.has(e.slug));
      if (!fresh.length) {
        transient = [`All ${rows.length} fighters are already in the group`];
        void render();
        return;
      }
      void commit([...state.slugs, ...fresh.map((e) => e.slug)]);
      $("#live").textContent = `${fresh.length} fighter${fresh.length === 1 ? "" : "s"} added to the group.`;
      return;
    }
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>("[data-add]");
    if (btn) add(btn.dataset.add!, bySlug.get(btn.dataset.add!)?.name ?? btn.dataset.add!);
  });
  $("#g-legend").addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && openCat && (ev.target as HTMLElement).closest(".grp__more")) closeMembers(true);
  });
  panel.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      closeMembers(true);
    }
  });

  $("#g-legend").addEventListener("click", (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>(".grp__rm");
    if (!btn) return;
    const name = bySlug.get(btn.dataset.slug!)?.name ?? groups.get(btn.dataset.slug!)?.label ?? "Fighter";
    $("#live").textContent = `${name} removed from the group.`;
    // Focus after the render: with a full group the input is still disabled until render re-enables it.
    void commit(state.slugs.filter((s) => s !== btn.dataset.slug)).then(() =>
      document.querySelector<HTMLInputElement>(".pick .combo__input")?.focus(),
    );
  });

  // Hover or focus on a card, table column or panel row lights its radar polygon.
  const hl = (ev: Event) => {
    const t = (ev.target as HTMLElement).closest<HTMLElement>("[data-poly]");
    highlightGroupPoly($("#g-radar"), ev.type === "mouseover" || ev.type === "focusin" ? (t?.dataset.poly ?? null) : null);
  };
  for (const sel of ["#g-legend", "#g-table", "#g-members"])
    for (const t of ["mouseover", "mouseout", "focusin", "focusout"]) $(sel).addEventListener(t, hl);

  let popId = 0;
  addEventListener("popstate", () => {
    const id = ++popId;
    void parse().then((u) => {
      if (id !== popId) return; // a newer navigation won
      state = u;
      transient = [];
      syncBlockFromUrl(document);
      void render();
    });
  });
  document.addEventListener("settings:change", () => void render());
  addEventListener("resize", () => fitBadges($("#g-legend")));
  document.fonts?.ready.then(() => fitBadges($("#g-legend")));
  void render();
}
