interface Props {
	value: number;
	max: number;
	onChange: (value: number) => void;
	label: string;
}

export const QuantityStepper = ({ value, max, onChange, label }: Props) => (
	<div className="stepper" role="group" aria-label={`${label} quantity`}>
		<button
			type="button"
			onClick={() => onChange(value - 1)}
			disabled={value <= 0}
			aria-label={`Remove one ${label}`}
		>
			-
		</button>
		<span aria-live="polite">{value}</span>
		<button
			type="button"
			onClick={() => onChange(value + 1)}
			disabled={value >= max}
			aria-label={`Add one ${label}`}
		>
			+
		</button>
	</div>
);
