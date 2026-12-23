import { IS_TRIAL } from '@/lib/server/site';
import { InfoLinks } from './info-links';
import { OutsidePanel } from './outside-panel';

export function SiteFooter() {
  return (
    <OutsidePanel>
      <footer className="border-t">
        <div className="mx-auto max-w-6xl px-5 py-5 sm:px-7">
          <InfoLinks />
          {IS_TRIAL && (
            <p className="mt-2 text-[15px] text-muted-foreground">
              Cupo está en pruebas: los pagos por la app son simulados. Solo pagas de verdad si el
              negocio te da su Nequi o su llave Bre-B.
            </p>
          )}
        </div>
      </footer>
    </OutsidePanel>
  );
}
