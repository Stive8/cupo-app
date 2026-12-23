import { IS_TRIAL } from '@/lib/server/site';
import { InfoLinks } from './info-links';
import { OutsidePanel } from './outside-panel';

export function SiteFooter() {
  return (
    <OutsidePanel>
      <footer className="mt-10 border-t">
        <div className="mx-auto max-w-5xl px-5 py-5">
          <InfoLinks />
          {IS_TRIAL && (
            <p className="mt-2 text-[15px] text-muted-foreground">
              Cupo está en pruebas: los pagos son simulados y no se cobra nada.
            </p>
          )}
        </div>
      </footer>
    </OutsidePanel>
  );
}
