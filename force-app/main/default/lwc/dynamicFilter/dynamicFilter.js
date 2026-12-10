import { LightningElement, api } from 'lwc';
import TIME_ZONE from '@salesforce/i18n/timeZone';

const ALL = '';
const INPUT_TYPES = new Set(['text', 'number', 'date']);
// Types that get an operator dropdown next to the value.
const OPERATOR_TYPES = new Set(['number', 'date']);
const DEFAULT_OPERATOR = 'eq';
const OPERATOR_OPTIONS = [
    { label: 'equals', value: 'eq' },
    { label: 'not equal to', value: 'ne' },
    { label: 'less than', value: 'lt' },
    { label: 'greater than', value: 'gt' },
    { label: 'less or equal', value: 'le' },
    { label: 'greater or equal', value: 'ge' }
];

/**
 * Generic client-side filter bar.
 *
 * filters: [{ label, api, type }] where type is 'picklist', 'text', 'number' or 'date'.
 *   - picklist: multi-select; options are the distinct values of `api` in tdata,
 *     and a row matches if its value is any of the selected ones.
 *   - date: compares the day of the row's value (date or datetime, in the user's
 *     Salesforce time zone) with the chosen day, using the selected operator.
 *   - number and date show an operator dropdown (equals, not equal to, less than,
 *     greater than, less or equal, greater or equal); default is equals.
 * tdata: the full, unfiltered rows.
 * Fires `filter` with detail.data = rows matching every active filter, whenever a
 * filter changes, filters are reset, or tdata changes.
 */
export default class DynamicFilter extends LightningElement {
    fields = [];
    _filters = [];
    _tdata = [];
    _filterQueued = false;

    @api
    get filters() {
        return this._filters;
    }
    set filters(value) {
        this._filters = Array.isArray(value) ? value : [];
        this.buildFields();
    }

    @api
    get tdata() {
        return this._tdata;
    }
    set tdata(value) {
        this._tdata = Array.isArray(value) ? value : [];
        this.buildFields();
        this.queueFilter();
    }

    get isResetDisabled() {
        return !this.fields.some(isActive);
    }

    handleChange(event) {
        const api = event.target.name;
        const value = event.detail.value ?? ALL;
        this.fields = this.fields.map((field) =>
            field.api === api ? { ...field, value } : field
        );
        this.applyFilters();
    }

    handleOperatorChange(event) {
        const api = event.target.dataset.api;
        const operator = event.detail.value;
        this.fields = this.fields.map((field) =>
            field.api === api ? { ...field, operator } : field
        );
        // Only re-filter if the operator affects an active filter.
        if (isActive(this.fields.find((field) => field.api === api))) {
            this.applyFilters();
        }
    }

    handleReset() {
        this.fields = this.fields.map((field) => ({
            ...field,
            value: field.isPicklist ? [] : ALL,
            operator: DEFAULT_OPERATOR
        }));
        this.applyFilters();
    }

    // Rebuild field state from config and data, keeping current selections.
    buildFields() {
        const previous = new Map(this.fields.map((f) => [f.api, f]));
        this.fields = this._filters.map((filter) => {
            const isPicklist = filter.type === 'picklist';
            const value =
                previous.get(filter.api)?.value ?? (isPicklist ? [] : ALL);
            const hasOperator = OPERATOR_TYPES.has(filter.type);
            const field = {
                ...filter,
                value,
                operator:
                    previous.get(filter.api)?.operator ?? DEFAULT_OPERATOR,
                operatorOptions: OPERATOR_OPTIONS,
                hasOperator,
                itemClass: `slds-col slds-grow-none filter-item${
                    hasOperator ? ' filter-item_operator' : ''
                }`,
                operatorLabel: `${filter.label} operator`,
                isPicklist,
                isInput: INPUT_TYPES.has(filter.type)
            };
            if (field.isPicklist) {
                field.options = this.buildOptions(filter.api, value);
            }
            return field;
        });
    }

    buildOptions(api, selectedValues) {
        const values = new Set();
        this._tdata.forEach((row) => {
            const value = row[api];
            if (value != null && value !== '') {
                values.add(String(value));
            }
        });
        // Keep selected values listed even if new data no longer contains them.
        selectedValues.forEach((value) => values.add(value));
        return [...values]
            .sort((a, b) => a.localeCompare(b))
            .map((value) => ({ label: value, value }));
    }

    // tdata is set while the parent renders; emit afterwards, once per batch.
    queueFilter() {
        if (this._filterQueued) {
            return;
        }
        this._filterQueued = true;
        Promise.resolve().then(() => {
            this._filterQueued = false;
            this.applyFilters();
        });
    }

    applyFilters() {
        const active = this.fields.filter(isActive);
        const data = active.length
            ? this._tdata.filter((row) =>
                  active.every((field) => matches(row[field.api], field))
              )
            : [...this._tdata];
        this.dispatchEvent(new CustomEvent('filter', { detail: { data } }));
    }
}

function isActive(field) {
    return Array.isArray(field?.value) ? field.value.length > 0 : !!field?.value;
}

function matches(rawValue, field) {
    if (rawValue == null || rawValue === '') {
        return false;
    }
    switch (field.type) {
        case 'picklist':
            return field.value.includes(String(rawValue));
        case 'date': {
            // YYYY-MM-DD strings sort the same way as the dates they hold.
            const key = toDateKey(rawValue);
            return key !== '' && compare(key, field.value, field.operator);
        }
        case 'number': {
            const number = Number(rawValue);
            return (
                !Number.isNaN(number) &&
                compare(number, Number(field.value), field.operator)
            );
        }
        default:
            return String(rawValue)
                .toLowerCase()
                .includes(String(field.value).toLowerCase());
    }
}

function compare(rowValue, filterValue, operator) {
    switch (operator) {
        case 'ne':
            return rowValue !== filterValue;
        case 'lt':
            return rowValue < filterValue;
        case 'gt':
            return rowValue > filterValue;
        case 'le':
            return rowValue <= filterValue;
        case 'ge':
            return rowValue >= filterValue;
        default:
            return rowValue === filterValue;
    }
}

let dateFormatter;
function getDateFormatter() {
    if (!dateFormatter) {
        const options = { year: 'numeric', month: '2-digit', day: '2-digit' };
        try {
            dateFormatter = new Intl.DateTimeFormat('en-US', {
                ...options,
                timeZone: TIME_ZONE
            });
        } catch (e) {
            dateFormatter = new Intl.DateTimeFormat('en-US', options);
        }
    }
    return dateFormatter;
}

// Returns YYYY-MM-DD, the format lightning-input type="date" uses.
function toDateKey(value) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return value;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return '';
    }
    const parts = {};
    getDateFormatter()
        .formatToParts(date)
        .forEach(({ type, value: part }) => {
            parts[type] = part;
        });
    return `${parts.year}-${parts.month}-${parts.day}`;
}
