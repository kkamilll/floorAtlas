import { CableLegend, StatusLegend } from './Legend';
import { Modal } from './ui/Modal';

const SHORTCUTS: Array<[keys: string, action: string]> = [
  ['V', 'Wskaźnik'],
  ['H / Spacja', 'Przesuwanie widoku'],
  ['W', 'Ściana'],
  ['B', 'Pokój'],
  ['C', 'Kabel'],
  ['F', 'Pokaż cały plan'],
  ['R / Shift+R', 'Obrót o 45°'],
  ['L', 'Blokada'],
  ['Strzałki', 'Przesunięcie obiektu'],
  ['Shift+klik', 'Zaznaczanie wielu'],
  ['Ctrl+C / V', 'Kopiuj / wklej przy kursorze'],
  ['Ctrl+D', 'Duplikuj'],
  ['Ctrl+Z / Y', 'Cofnij / ponów'],
  ['Delete', 'Usuń'],
  ['Esc', 'Przerwij / odznacz'],
  ['Prawy klik', 'Menu obiektu'],
  ['Dwuklik', 'Edycja właściwości']
];

export function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Legenda i skróty" onClose={onClose}>
      <div className="modal-body">
        <div className="two-columns">
          <section>
            <h3>Kable</h3>
            <CableLegend />
          </section>
          <section>
            <h3>Statusy</h3>
            <StatusLegend />
          </section>
        </div>
        <section>
          <h3>Skróty</h3>
          <dl className="shortcuts">
            {SHORTCUTS.map(([keys, action]) => (
              <div key={keys}>
                <dt>
                  <kbd>{keys}</kbd>
                </dt>
                <dd>{action}</dd>
              </div>
            ))}
          </dl>
        </section>
        <p className="muted">Jedna kratka na mapie to 0,5 m.</p>
      </div>
    </Modal>
  );
}
