// The indicator takes the free space between the header buttons and its
// segments shrink (32px max, 4px min), so long wizards no longer push
// "Save & Exit" past the right edge at tablet widths.
export function StepIndicator({ currentStep, totalSteps }) {
  return (
    <div className="hidden md:flex flex-1 min-w-0 mx-4 items-center justify-center gap-1">
      {Array.from({ length: totalSteps }).map((_, index) => (
        <div
          key={index}
          className={`h-1 flex-1 min-w-[4px] max-w-8 rounded-full ${
            index <= currentStep ? "bg-brightGreen" : "bg-gray-300"
          }`}
        />
      ))}
    </div>
  );
}
export function EditStepIndicator({ currentStep, totalSteps, onStepClick }) {
  return (
    <div className="hidden md:flex flex-1 min-w-0 mx-4 items-center justify-center gap-1">
      {Array.from({ length: totalSteps }).map((_, index) => {
        const isCompleted = index <= currentStep;

        return (
          // 24 px tall to hit (WCAG 2.5.8; px: the root font is 15 px); the bar inside stays 4 px
          <button
            key={index}
            type="button"
            onClick={() => onStepClick(index)}
            className="group flex h-[24px] flex-1 min-w-[4px] max-w-8 cursor-pointer items-center"
            aria-label={`Go to step ${index + 1}`}
            aria-current={index === currentStep ? "step" : undefined}
          >
            <span
              className={`h-1 w-full rounded-full transition-all group-hover:opacity-80 ${
                isCompleted ? "bg-brightGreen" : "bg-gray-300"
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}

// Phones: Airbnb's progress line along the footer's top edge (the header's
// segments are desktop-only, so phones had no sense of how far along they were).
// Sits on the footer's 4 px grey top border, which is its track.
export function StepProgressLine({ currentStep, totalSteps }) {
  if (!totalSteps) return null;
  const step = Math.min(currentStep + 1, totalSteps);
  return (
    <div
      className="absolute inset-x-0 -top-1 h-1 md:hidden"
      role="progressbar"
      aria-label="Listing steps"
      aria-valuemin={1}
      aria-valuemax={totalSteps}
      aria-valuenow={step}
      aria-valuetext={`Step ${step} of ${totalSteps}`}
    >
      <div
        className="h-full bg-brightGreen transition-[width] duration-300 motion-reduce:transition-none"
        style={{ width: `${(step / totalSteps) * 100}%` }}
      />
    </div>
  );
}
