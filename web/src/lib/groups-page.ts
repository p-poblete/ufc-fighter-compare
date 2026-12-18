// Client script of /groups/: list in the URL (?f=), picker, legend, radar and table (docs/spec.md §11.1 #3).
import { loadFighter, loadIndex, type Fighter, type IndexEntry } from "./data";
import { disposeCharts, drawCharts, drawGroupRadar, syncBlockFromUrl } from "./charts";
import { setupFightDialog } from "./dialog";
import { esc, DASH } from "./format";
import { GROUP_COLORS, MAX_GROUP, MIN_GROUP, NOTE_FULL, NOTE_FEW, bestPerRow, groupPcts, groupPopulation, groupQuery, parseGroup } from "./groups";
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
  const parse = () => parseGroup(new URLSearchParams(location.search).get("f"), (s) => bySlug.has(s));
  let state = parse();
  // Clean URL: the shown list is the canonical one (duplicates, unknown and extra slugs dropped); the notices stay on screen.
  const query = (slugs: string[]) => groupQuery(slugs, new URLSearchParams(location.search));
  if (location.search !== query(state.slugs)) history.replaceState(null, "", `${location.pathname}${query(state.slugs)}`);
  let transient: string[] = [];
  let renderId = 0;

  async function render(): Promise<void> {
    const id = ++renderId;
    let fs: Fighter[];
    try {
      fs = await Promise.all(state.slugs.map((s) => loadFighter(s)));
    } catch {
      if (id === renderId) $("#g-notes").innerHTML = `<li class="warn">A fighter could not load. Check your connection and try again.</li>`;
      return;
    }
    if (id !== renderId) return;
    const full = fs.length >= MAX_GROUP;
    const notes = [...state.notes, ...transient];
    if (full && !notes.includes(NOTE_FULL)) notes.push(NOTE_FULL);
    if (fs.length < MIN_GROUP && !notes.includes(NOTE_FEW)) notes.push(NOTE_FEW);
    $("#g-notes").innerHTML = notes.map((n) => `<li class="warn">${esc(n)}</li>`).join("");
    const pick = $(".pick");
    pick.classList.toggle("is-off", full);
    pick.querySelectorAll<HTMLInputElement | HTMLButtonElement>("input, button").forEach((el) => (el.disabled = full));

    const { pop, division } = groupPopulation(fs, settings().base === "global");
    const pcts = fs.map((f) => groupPcts(f, pop));
    const color = (i: number) => GROUP_COLORS[i];
    const ready = fs.length >= MIN_GROUP;

    // Fighter cards (same card as the directory, tinted with the fighter's group colour); empty slots up to two
    $("#g-pop").textContent = !fs.length ? "" : division ? `Percentiles vs ${division}` : "Percentiles vs all fighters";
    const stat = (v: number | null | undefined, d: number, suffix = "") => (v == null ? DASH : `${v.toFixed(d)}${suffix}`);
    const finish = (f: Fighter) => {
      const wins = Object.values(f.wins_by).reduce((a, b) => a + b, 0);
      return wins ? ((f.wins_by["KO/TKO"] + f.wins_by.SUB) / wins) * 100 : null;
    };
    const cards = fs.map(
      (f, i) => `<li class="dcard panel grp__card" data-accent="none" style="--solo:${color(i)}" aria-label="${esc(f.name)}">
          <div class="id--square dcard__photo">${portrait(f)}${championMark(f)}</div>
          <button type="button" class="grp__rm" data-slug="${f.slug}" aria-label="Remove ${esc(f.name)} from the group"><span aria-hidden="true">×</span></button>
          <div class="dcard__body">
            <h3 class="dcard__name"><a href="/fighters/${esc(f.slug)}/">${esc(f.name)}</a></h3>
            <p class="dcard__sub"><span>${esc(f.weight_class ?? "No division")}</span><span class="dcard__rec">${esc(recordText(f))}</span></p>
            ${badges(f, true, true)}
            ${pcts[i] ? "" : `<span class="nodata">No data · ${NO_DATA}</span>`}
            <dl class="dcard__stats">
              <div><dt>SLpM</dt><dd>${stat(f.career?.slpm, 2)}</dd></div>
              <div><dt>TDAvg</dt><dd>${stat(f.career?.td_avg, 2)}</dd></div>
              <div><dt>Finish</dt><dd>${stat(finish(f), 0, "%")}</dd></div>
            </dl>
          </div>
        </li>`,
    );
    for (let i = fs.length; i < MIN_GROUP; i++) cards.push(`<li class="grp__slot" aria-hidden="true">Add a fighter</li>`);
    $("#g-legend").innerHTML = cards.join("");
    fitBadges($("#g-legend"));

    // Radar: one polygon per fighter with data; empty web below 2 fighters
    const radar = $("#g-radar");
    drawGroupRadar(
      radar,
      ready ? fs.flatMap((f, i) => (pcts[i] ? [{ name: f.name, color: color(i), values: METRICS.map(([m]) => pcts[i]![m]) }] : [])) : [],
    );
    radar.setAttribute("aria-label", ready ? `Radar of the eight style percentiles for ${fs.map((f) => f.name).join(", ")}` : "Empty radar: add at least 2 fighters");

    // Chart block (needs two fighters; the dialog opens from a point in the fighter's colour)
    // Below two fighters the block stays as a skeleton: empty charts, controls off.
    const block = $("#g-charts");
    block.classList.toggle("is-skel", !ready);
    block.inert = !ready;
    if (ready) drawCharts($("#app"), fs.map((f, i) => ({ f, color: color(i) })), fs.map(() => "solo"));
    else disposeCharts(block);

    // Table
    const panel = $("#g-table-panel");
    panel.classList.toggle("is-skel", !ready);
    if (!ready) {
      const names = Array.from({ length: MIN_GROUP }, (_, i) => fs[i]?.name);
      const head = names.map((n) => `<th scope="col">${n ? esc(n) : '<span class="skel skel--name"></span>'}</th>`).join("");
      const cell = `<td><span class="skel"></span><span class="grp__bar"></span></td>`.repeat(MIN_GROUP);
      const rows = METRICS.map(([, label]) => `<tr><th scope="row">${label}</th>${cell}</tr>`).join("");
      $("#g-table").innerHTML = `<caption class="sr">Empty metrics table: add at least 2 fighters</caption><thead><tr><th scope="col"><span class="sr">Metric</span></th>${head}</tr></thead><tbody>${rows}</tbody>`;
    } else {
      const best = bestPerRow(pcts, METRICS.map(([m]) => m));
      const head = fs.map((f, i) => `<th scope="col" style="--gc:${color(i)}"><span class="grp__dot" aria-hidden="true"></span>${esc(f.name)}</th>`).join("");
      const rows = METRICS.map(([m, label]) => {
        const cells = fs
          .map((f, i) => {
            const p = pcts[i];
            if (!p) return `<td class="nodata" style="--gc:${color(i)}">No data</td>`;
            const top = best[m][i];
            const v = f.career ? RAW[m](f.career[m]) : DASH;
            return `<td style="--gc:${color(i)}"${top ? ' class="is-best"' : ""}>
              <span class="grp__val">${top ? '<i class="grp__pt" aria-hidden="true"></i>' : ""}${v}${top ? '<span class="sr"> (best in row)</span>' : ""}</span>
              <span class="grp__pct">P${Math.round(p[m])}</span>
              <span class="grp__bar" aria-hidden="true"><i style="width:${Math.round(p[m])}%"></i></span></td>`;
          })
          .join("");
        return `<tr><th scope="row">${label}</th>${cells}</tr>`;
      }).join("");
      $("#g-table").innerHTML = `<caption class="sr">Style metrics for ${fs.length} fighters: real value and percentile</caption><thead><tr><th scope="col"><span class="sr">Metric</span></th>${head}</tr></thead><tbody>${rows}</tbody>`;
    }
    document.title = fs.length ? `${fs.map((f) => f.name).join(" · ")} · UFC Fighter Compare` : "Groups · UFC Fighter Compare";
  }

  function commit(slugs: string[], note: string[] = []): Promise<void> {
    state = { slugs, notes: [] };
    transient = note;
    history.pushState(null, "", `${location.pathname}${query(slugs)}`);
    return render();
  }

  setupPicker("g", prepare(index), (_side, slug) => {
    const name = bySlug.get(slug)?.name ?? slug;
    if (state.slugs.includes(slug)) {
      transient = [`${name} is already in the group`];
      void render();
    } else if (state.slugs.length >= MAX_GROUP) {
      transient = [NOTE_FULL];
      void render();
    } else {
      void commit([...state.slugs, slug]);
      $("#live").textContent = `${name} added to the group.`;
    }
  });

  $("#g-legend").addEventListener("click", (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>(".grp__rm");
    if (!btn) return;
    const name = bySlug.get(btn.dataset.slug!)?.name ?? "Fighter";
    $("#live").textContent = `${name} removed from the group.`;
    // Focus after the render: with 4 fighters the input is still disabled until render re-enables it.
    void commit(state.slugs.filter((s) => s !== btn.dataset.slug)).then(() =>
      document.querySelector<HTMLInputElement>(".pick .combo__input")?.focus(),
    );
  });

  addEventListener("popstate", () => {
    state = parse();
    transient = [];
    syncBlockFromUrl(document);
    void render();
  });
  document.addEventListener("settings:change", () => void render());
  addEventListener("resize", () => fitBadges($("#g-legend")));
  document.fonts?.ready.then(() => fitBadges($("#g-legend")));
  void render();
}
