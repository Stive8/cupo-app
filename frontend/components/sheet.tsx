'use client';

import type { ReactNode } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { XIcon } from 'lucide-react';

/** Hoja que sube desde abajo para hacer una sola cosa. */
export function Sheet({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-[#0F1C14]/50 duration-150 data-open:animate-in data-open:fade-in-0" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] w-full max-w-[520px] flex-col gap-4.5 overflow-auto rounded-t-[20px] bg-background px-6 pt-5 pb-7 outline-none duration-200 data-open:animate-in data-open:slide-in-from-bottom-8 motion-reduce:animate-none">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="font-heading text-[25px] leading-tight font-semibold">
                {title}
              </Dialog.Title>
              {description && (
                <Dialog.Description className="mt-0.5 text-muted-foreground">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close
              aria-label="Cerrar"
              className="-mt-1 -mr-2.5 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <XIcon className="size-5" />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
