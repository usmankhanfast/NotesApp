/**
 * Removes note shares that a changed, deactivated or deleted sharing rule used to grant.
 * Started by NoteSharingRuleTrigger.
 *
 * A "route" is the key author|recipient|object: the author's notes linked to records
 * of that object are shared with the recipient.
 */
public without sharing class NoteSharingRevokeBatch implements Database.Batchable<SObject>, Database.Stateful {
    private Set<String> removedRoutes;
    private Set<Id> authorIds = new Set<Id>();
    private Set<Id> recipientIds = new Set<Id>();
    private Integer revokedCount = 0;
    private Integer failedCount = 0;

    public NoteSharingRevokeBatch(Set<String> removedRoutes) {
        this.removedRoutes = removedRoutes;
        for (String route : removedRoutes) {
            List<String> parts = route.split('\\|');
            authorIds.add((Id) parts[0]);
            recipientIds.add((Id) parts[1]);
        }
    }

    // newRules is null when the rules were deleted.
    public static void revokeRemovedRoutes(List<Note_Sharing_Rule__c> oldRules, List<Note_Sharing_Rule__c> newRules) {
        Set<String> removed = getRoutes(oldRules);
        if (newRules != null) {
            removed.removeAll(getRoutes(newRules));
        }
        if (!removed.isEmpty()) {
            Database.executeBatch(new NoteSharingRevokeBatch(removed), 200);
        }
    }

    private static Set<String> getRoutes(List<Note_Sharing_Rule__c> rules) {
        Set<String> routes = new Set<String>();
        for (Note_Sharing_Rule__c rule : rules) {
            if (!rule.Is_Active__c || rule.Source_User__c == null || rule.Target_User__c == null) {
                continue;
            }
            Boolean bothWays = rule.Sharing_Direction__c == NoteSharingBatch.SHARE_BOTH_WAYS;
            if (bothWays || rule.Sharing_Direction__c == NoteSharingBatch.SHARES_WITH) {
                routes.add(makeRoute(rule.Source_User__c, rule.Target_User__c, rule.Object_Name__c));
            }
            if (bothWays) {
                routes.add(makeRoute(rule.Target_User__c, rule.Source_User__c, rule.Object_Name__c));
            }
        }
        return routes;
    }

    private static String makeRoute(Id authorId, Id recipientId, String objectName) {
        return authorId + '|' + recipientId + '|' + objectName;
    }

    public Database.QueryLocator start(Database.BatchableContext bc) {
        return Database.getQueryLocator([
            SELECT Id, ContentDocumentId, ContentDocument.CreatedById, LinkedEntityId, ShareType
            FROM ContentDocumentLink
            WHERE LinkedEntityId IN :recipientIds
            AND ContentDocument.CreatedById IN :authorIds
        ]);
    }

    public void execute(Database.BatchableContext bc, List<ContentDocumentLink> scope) {
        // Read now rather than when the job was queued, so later rule changes count.
        Set<String> activeRoutes = getRoutes([
            SELECT Source_User__c, Target_User__c, Sharing_Direction__c, Object_Name__c, Is_Active__c
            FROM Note_Sharing_Rule__c
            WHERE Is_Active__c = true
        ]);
        Map<Id, Set<String>> objectsByNote = getObjectsByNote(scope);

        List<ContentDocumentLink> linksToDelete = new List<ContentDocumentLink>();
        for (ContentDocumentLink link : scope) {
            // NoteSharingBatch only creates viewer links; leave owner and collaborator links alone.
            if (link.ShareType != 'V' || !objectsByNote.containsKey(link.ContentDocumentId)) {
                continue;
            }
            Boolean wasShared = false;
            Boolean stillShared = false;
            // A note can be linked to several objects, so another rule may still share it.
            for (String objectName : objectsByNote.get(link.ContentDocumentId)) {
                String route = makeRoute(link.ContentDocument.CreatedById, link.LinkedEntityId, objectName);
                wasShared = wasShared || removedRoutes.contains(route);
                stillShared = stillShared || activeRoutes.contains(route);
            }
            if (wasShared && !stillShared) {
                linksToDelete.add(link);
            }
        }
        deleteLinks(linksToDelete);
    }

    private Map<Id, Set<String>> getObjectsByNote(List<ContentDocumentLink> scope) {
        Set<Id> noteIds = new Set<Id>();
        for (ContentDocumentLink link : scope) {
            noteIds.add(link.ContentDocumentId);
        }
        Map<Id, Set<String>> objectsByNote = new Map<Id, Set<String>>();
        for (ContentDocumentLink link : [
            SELECT ContentDocumentId, LinkedEntityId
            FROM ContentDocumentLink
            WHERE ContentDocumentId IN :noteIds
        ]) {
            if (!objectsByNote.containsKey(link.ContentDocumentId)) {
                objectsByNote.put(link.ContentDocumentId, new Set<String>());
            }
            objectsByNote.get(link.ContentDocumentId).add(String.valueOf(link.LinkedEntityId.getSObjectType()));
        }
        return objectsByNote;
    }

    private void deleteLinks(List<ContentDocumentLink> links) {
        for (Database.DeleteResult result : Database.delete(links, false)) {
            if (result.isSuccess()) {
                revokedCount++;
                continue;
            }
            failedCount++;
            for (Database.Error err : result.getErrors()) {
                System.debug(LoggingLevel.ERROR, 'Removing note share failed: ' + err.getMessage());
            }
        }
    }

    public void finish(Database.BatchableContext bc) {
        System.debug('Note shares removed: ' + revokedCount + ', failed: ' + failedCount);
    }
}
