import LightningDatatable from 'lightning/datatable';
import hoverText from './hoverText.html';

/**
 * lightning-datatable plus a `hoverText` column type: truncated text that shows
 * its full value in a tooltip.
 */
export default class NotesDatatable extends LightningDatatable {
    static customTypes = {
        hoverText: {
            template: hoverText,
            standardCellLayout: true
        }
    };
}
