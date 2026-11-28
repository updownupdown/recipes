import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { goBack } from '../hooks';
import { Icon } from '../icons';
import { plainFractions } from '../quantity';
import type { Recipe } from '../types';

/* A plain, printable layout for one or more recipes. "Save as PDF" opens the device's print sheet,
   where every phone and computer can save a PDF. On paper only the sheet itself shows. */

export const PRINT_KEY = 'print-ids';

/** Opens the print layout for these recipes. */
export function openPrint(ids: string[]) {
  try { sessionStorage.setItem(PRINT_KEY, JSON.stringify(ids)); } catch { /* ignore */ }
  location.hash = '#/print/' + (ids.length === 1 ? ids[0] : 'list');
}

function idsFor(arg?: string): string[] {
  if (arg && arg !== 'list') return [arg];
  try { return JSON.parse(sessionStorage.getItem(PRINT_KEY) || '[]'); } catch { return []; }
}

function host(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

function PrintRecipe({ r }: { r: Recipe }) {
  const ings = r.ingredients.filter((l) => l.trim());
  const notes = r.notes?.trim();
  const meta = [r.time, r.servings && `${r.servings} serving${r.servings === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
  return (
    <article className="pr">
      <h1>{r.title}</h1>
      {r.categories.length > 0 && <p className="pr-cats">{r.categories.join(' · ')}</p>}
      {(meta || r.source) && <p className="pr-meta">{meta}{meta && r.source ? ' · ' : ''}{r.source && <a href={r.source}>{host(r.source)}</a>}</p>}
      <div className="pr-cols">
        {ings.length > 0 && (
          <section className="pr-ing">
            <h2>Ingredients</h2>
            <ul>
              {ings.map((l, i) => l.startsWith('#')
                ? <li key={i} className="pr-sub">{l.replace(/^#+\s*/, '')}</li>
                : <li key={i}>{plainFractions(l)}</li>)}
            </ul>
          </section>
        )}
        {r.instructions.length > 0 && (
          <section className="pr-steps">
            <h2>Steps</h2>
            <ol>{r.instructions.filter((s) => s.trim()).map((s, i) => <li key={i}>{plainFractions(s)}</li>)}</ol>
          </section>
        )}
      </div>
      {notes && (
        <section className="pr-notes">
          <h2>Notes</h2>
          {notes.split('\n').filter((l) => l.trim()).map((l, i) => <p key={i}>{l}</p>)}
        </section>
      )}
    </article>
  );
}

export function PrintView({ recipes, arg }: { recipes: Recipe[]; arg?: string }) {
  const ids = idsFor(arg);
  const list = ids.map((id) => recipes.find((r) => r.id === id && !r.deleted)).filter((r): r is Recipe => !!r);
  const title = list.length === 1 ? list[0].title : `MyRecipes (${list.length} recipes)`;
  useEffect(() => {
    const before = document.title;
    document.title = title; // becomes the PDF's file name
    document.body.classList.add('printing');
    return () => { document.title = before; document.body.classList.remove('printing'); };
  }, [title]);

  return createPortal(
    <div className="print-sheet">
      <div className="print-bar">
        <button type="button" className="ib flat" onClick={() => goBack('')} aria-label="Back"><Icon name="back" /></button>
        <span className="grow">{list.length === 1 ? 'Print or save as PDF' : `${list.length} recipes`}</span>
        <button type="button" className="btn" disabled={!list.length} onClick={() => print()}><Icon name="download" size={16} />Save as PDF</button>
      </div>
      <p className="print-hint muted small">In the print window, choose “Save as PDF” as the printer (on iPhone, tap Share then Save to Files).</p>
      {list.length ? list.map((r) => <PrintRecipe key={r.id} r={r} />) : <p className="muted">No recipes to print.</p>}
    </div>,
    document.body,
  );
}
