/** La tablita que responde la pregunta de la portada. Cuelga de dos cuerdas y se mece al llegar. */
export function HangingSign({ title, text }: { title: string; text: string }) {
  return (
    <div className="-mt-5 flex w-34 max-[359px]:w-28 origin-top animate-[mecer_1.8s_ease-in-out_250ms_backwards] flex-col items-center sm:row-span-2 sm:-mt-10 sm:mr-6 sm:w-60">
      <svg
        viewBox="0 0 240 60"
        aria-hidden="true"
        className="h-13 w-full sm:h-20"
        preserveAspectRatio="none"
      >
        <path
          d="M120 0L30 60M120 0L210 60"
          fill="none"
          stroke="var(--primary)"
          strokeWidth="2.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <p className="w-full rounded-lg bg-primary px-2 pt-2.5 pb-3 sm:px-4 text-center text-white">
        <span className="letrero block text-[44px] max-[359px]:text-4xl leading-none text-cupo sm:text-[76px]">
          {title}
        </span>
        <span className="block text-sm font-medium sm:text-base">{text}</span>
      </p>
    </div>
  );
}
