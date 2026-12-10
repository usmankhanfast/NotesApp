import { LightningElement } from 'lwc';
import getNotes from '@salesforce/apex/NotesController.getNotes';

export default class RecordTable extends LightningElement {
    notes = [];
    filteredNotes = [];
    searchKey = '';
    isLoading = false;
    defaultSortDirection = 'asc';
    sortedDirection = 'asc';
    sortedBy;
    columns = [
        {
            label: 'Title',
            fieldName: 'recordUrl',
            type: 'url',
            sortable: true,
            typeAttributes: {
                label: { fieldName: 'Title' },
                target: '_self'
            }
        },
        {
            label: 'Body',
            fieldName: 'TextPreview',
            type: 'hoverText'
        },
        {
            label: 'Type',
            fieldName: 'RelatedEntityName',
            type: 'text',
            sortable: true
        },
        {
            label: 'Name',
            fieldName: 'relatedUrl',
            type: 'url',
            sortable: true,
            typeAttributes: {
                label: { fieldName: 'RelatedName' },
                target: '_self'
            }
        },
        {
            label: 'Created Date',
            fieldName: 'CreatedDate',
            type: 'date',
            sortable: true,
            typeAttributes: {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                hour12: true
            }
        },
        {
            label: 'Created By',
            fieldName: 'createdByUrl',
            type: 'url',
            sortable: true,
            typeAttributes: {
                label: { fieldName: 'CreatedByName' },
                target: '_self'
            }
        }
    ];

    filters = [
        { label: 'Type', api: 'RelatedEntityName', type: 'picklist' },
        { label: 'Created Date', api: 'CreatedDate', type: 'date' },
        { label: 'Created By', api: 'CreatedByName', type: 'picklist' }
    ];

    sortFieldMap = {
        recordUrl: 'Title',
        relatedUrl: 'RelatedName',
        createdByUrl: 'CreatedByName'
    };

    connectedCallback() {
        this.loadNotes();
    }

    handleRefresh() {
        this.loadNotes();
    }

    handleSearch(event) {
        this.searchKey = event.target.value;
        this.loadNotes();
    }

    async loadNotes() {
        this.isLoading = true;
        try {
            const result = await getNotes({
                searchKey: this.searchKey
            });

            this.notes = result.map(note => ({
                ...note,
                rowKey: note.Id + '_' + note.RelatedId,
                recordUrl: '/' + note.Id,
                relatedUrl: '/' + note.RelatedId,
                createdByUrl: '/' + note.CreatedById
            }));
        } catch (error) {
            this.notes = [];
            this.filteredNotes = [];
            console.error(
                'Error loading notes:',
                error
            );

        } finally {
            this.isLoading = false;
        }
    }

    handleFilter(event) {
        this.filteredNotes = event.detail.data;
        if (this.sortedBy) {
            this.sortData(this.sortedBy, this.sortedDirection);
        }
    }

    get showNoRecords() {
        return !this.isLoading && this.filteredNotes.length === 0;
    }

    get cardTitle() {
        return `Notes (${this.filteredNotes.length})`;
    }

    onHandleSort(event) {
        this.sortedBy = event.detail.fieldName;
        this.sortedDirection = event.detail.sortDirection;
        this.sortData(this.sortedBy, this.sortedDirection);
    }

    sortData(fieldName, direction) {
        const sortField = this.sortFieldMap[fieldName] || fieldName;
        let sortedData = [...this.filteredNotes];

        sortedData.sort((a, b) => {
            let valueA = a[sortField];
            let valueB = b[sortField];
            if (valueA == null) valueA = '';
            if (valueB == null) valueB = '';

            if (typeof valueA === 'string' && typeof valueB === 'string') {
                valueA = valueA.toLowerCase();
                valueB = valueB.toLowerCase();
            }

            if (valueA > valueB) {
                return direction === 'asc' ? 1 : -1;
            } else if (valueA < valueB) {
                return direction === 'asc' ? -1 : 1;
            }
            return 0;
        });
        this.filteredNotes = sortedData;
    }
}