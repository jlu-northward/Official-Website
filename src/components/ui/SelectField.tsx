import * as Select from "@radix-ui/react-select";
import { FiCheck, FiChevronDown, FiChevronUp } from "react-icons/fi";
import "./select-field.css";

export interface SelectOption {
	value: string;
	label: string;
	disabled?: boolean;
}
/** 贴合触发器的下拉选择，复用 Radix 的焦点、键盘导航和滚动处理。 */
export default function SelectField({
	value,
	onValueChange,
	options,
	label,
	placeholder = "选择一项",
	disabled = false,
	required = false,
	name,
}: {
	value: string;
	onValueChange(value: string): void;
	options: SelectOption[];
	label: string;
	placeholder?: string;
	disabled?: boolean;
	required?: boolean;
	name?: string;
}) {
	return (
		<Select.Root
			value={value}
			onValueChange={onValueChange}
			disabled={disabled}
			required={required}
			name={name}
		>
			<Select.Trigger className="select-field-trigger" aria-label={label}>
				<Select.Value placeholder={placeholder}>
					{options.find((option) => option.value === value)?.label}
				</Select.Value>
				<Select.Icon>
					<FiChevronDown />
				</Select.Icon>
			</Select.Trigger>
			<Select.Portal>
				<Select.Content
					className="select-field-content"
					position="popper"
					align="start"
					sideOffset={4}
					collisionPadding={8}
				>
					<Select.ScrollUpButton className="select-field-scroll">
						<FiChevronUp />
					</Select.ScrollUpButton>
					<Select.Viewport className="select-field-viewport">
						{options.map((option) => (
							<Select.Item
								key={option.value}
								value={option.value}
								disabled={option.disabled}
								className="select-field-option"
							>
								<Select.ItemText>{option.label}</Select.ItemText>
								<Select.ItemIndicator>
									<FiCheck />
								</Select.ItemIndicator>
							</Select.Item>
						))}
					</Select.Viewport>
					<Select.ScrollDownButton className="select-field-scroll">
						<FiChevronDown />
					</Select.ScrollDownButton>
				</Select.Content>
			</Select.Portal>
		</Select.Root>
	);
}
