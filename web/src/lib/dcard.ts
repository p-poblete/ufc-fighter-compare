// The directory card, shared by /fighters/ and the member carousel of /groups/ (spec §15.1 #13).
import type { DirectoryEntry } from "./data";
import { esc } from "./format";
import { badges, championMark, portrait } from "./render";

const stat = (v: number | undefined, d: number, suffix = "") => (v == null ? "—" : `${v.toFixed(d)}${suffix}`);

/** `action` is extra HTML at the end of the card body. */
export function dcard(e: DirectoryEntry, action = ""): string {
  const photo = e.p ? { url: e.p.u, width: e.p.w, height: e.p.h, author: e.p.a, license: e.p.l, license_url: e.p.lu, page: e.p.pg } : null;
  const style = badges({ archetype: e.a ?? null, discipline: e.di ?? null, specialties: e.sp ?? [] } as never, true, true);
  return `<li class="dcard panel" data-tone="solo" data-accent="${esc(e.a ?? "none")}" aria-label="${esc(e.n)}">
        <div class="id--square dcard__photo">${portrait({ name: e.n, photo })}${championMark({ belts: e.belts })}</div>
        <div class="dcard__body">
          <h3 class="dcard__name"><a href="/fighters/${esc(e.s)}/">${esc(e.n)}</a></h3>
          <p class="dcard__sub"><span>${esc(e.d ?? "No division")}</span><span class="dcard__rec">${esc(e.r)}</span></p>
          ${style}
          <dl class="dcard__stats">
            <div><dt>SLpM</dt><dd>${stat(e.sl, 2)}</dd></div>
            <div><dt>TDAvg</dt><dd>${stat(e.td, 2)}</dd></div>
            <div><dt>Finish</dt><dd>${stat(e.fr == null ? undefined : Math.round(e.fr), 0, "%")}</dd></div>
          </dl>${action}
        </div>
      </li>`;
}
