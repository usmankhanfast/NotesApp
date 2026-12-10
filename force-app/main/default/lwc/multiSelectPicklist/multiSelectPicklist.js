import { LightningElement, api } from 'lwc';

/**
 * Multi-select dropdown styled like lightning-combobox.
 *
 * options: [{ label, value }]
 * value: array of selected values
 * Fires `change` with detail { name, value } (value is the new array).
 * The list stays open while picking; it closes on Escape or when focus leaves.
 */
export default class MultiSelectPicklist extends LightningElement {
    @api label;
    @api name;
    @api placeholder = 'All';
    @api options = [];

    isOpen = false;
    activeIndex = -1;
    _value = [];

    @api
    get value() {
        return this._value;
    }
    set value(value) {
        this._value = Array.isArray(value) ? [...value] : [];
    }

    get items() {
        return (this.options || []).map((option, index) => {
            const selected = this._value.includes(option.value);
            return {
                ...option,
                id: `option-${index}`,
                index,
                selected,
                ariaSelected: String(selected),
                className:
                    'slds-media slds-listbox__option slds-listbox__option_plain slds-media_small' +
                    (index === this.activeIndex ? ' slds-has-focus' : '')
            };
        });
    }

    get hasOptions() {
        return this.options && this.options.length > 0;
    }

    get displayText() {
        const count = this._value.length;
        if (count === 0) {
            return this.placeholder;
        }
        if (count === 1) {
            return this.labelFor(this._value[0]);
        }
        return `${count} selected`;
    }

    get selectedTitle() {
        return this._value.map((value) => this.labelFor(value)).join(', ');
    }

    get dropdownClass() {
        return (
            'slds-combobox slds-dropdown-trigger slds-dropdown-trigger_click' +
            (this.isOpen ? ' slds-is-open' : '')
        );
    }

    get ariaExpanded() {
        return String(this.isOpen);
    }

    get activeDescendant() {
        return this.isOpen && this.activeIndex >= 0
            ? `option-${this.activeIndex}`
            : null;
    }

    labelFor(value) {
        const option = (this.options || []).find((o) => o.value === value);
        return option ? option.label : value;
    }

    toggleOpen() {
        if (this.isOpen) {
            this.close();
        } else {
            this.open();
        }
    }

    open() {
        this.isOpen = true;
        this.activeIndex = this.hasOptions ? 0 : -1;
    }

    close() {
        this.isOpen = false;
        this.activeIndex = -1;
    }

    handleBlur() {
        this.close();
    }

    // Keep focus on the trigger so the list stays open while picking or scrolling.
    handleListMouseDown(event) {
        event.preventDefault();
    }

    handleOptionClick(event) {
        const index = Number(event.currentTarget.dataset.index);
        this.activeIndex = index;
        this.toggleValue(this.options[index].value);
    }

    handleKeyDown(event) {
        const count = this.hasOptions ? this.options.length : 0;
        switch (event.key) {
            case 'ArrowDown':
                event.preventDefault();
                if (!this.isOpen) {
                    this.open();
                } else if (count) {
                    this.activeIndex = (this.activeIndex + 1) % count;
                }
                break;
            case 'ArrowUp':
                event.preventDefault();
                if (!this.isOpen) {
                    this.open();
                } else if (count) {
                    this.activeIndex = (this.activeIndex - 1 + count) % count;
                }
                break;
            case 'Enter':
            case ' ':
                event.preventDefault();
                if (this.isOpen && this.activeIndex >= 0) {
                    this.toggleValue(this.options[this.activeIndex].value);
                } else {
                    this.open();
                }
                break;
            case 'Escape':
                if (this.isOpen) {
                    event.preventDefault();
                    event.stopPropagation();
                    this.close();
                }
                break;
            default:
        }
    }

    toggleValue(value) {
        this._value = this._value.includes(value)
            ? this._value.filter((v) => v !== value)
            : [...this._value, value];
        this.dispatchEvent(
            new CustomEvent('change', {
                detail: { name: this.name, value: [...this._value] }
            })
        );
    }
}
