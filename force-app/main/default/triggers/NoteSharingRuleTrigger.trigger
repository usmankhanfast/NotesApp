trigger NoteSharingRuleTrigger on Note_Sharing_Rule__c (after update, after delete) {
    NoteSharingRevokeBatch.revokeRemovedRoutes(Trigger.old, Trigger.new);
}
