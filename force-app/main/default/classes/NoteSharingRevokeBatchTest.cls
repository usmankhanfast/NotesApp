@IsTest
private class NoteSharingRevokeBatchTest {
    private static User alice;
    private static User me = new User(Id = UserInfo.getUserId());
    private static Account acc;
    private static Id myNoteId;
    private static Id aliceNoteId;

    // "me" plays Bob, so the test only needs one extra user license.
    private static void setUpNotes() {
        System.runAs(me) {
            alice = new User(
                FirstName = 'Alice',
                LastName = 'Test',
                Alias = 'alicet',
                Email = 'alice@example.com',
                Username = 'alice' + Crypto.getRandomLong() + '@example.com',
                ProfileId = [SELECT Id FROM Profile WHERE Name = 'Standard Platform User'].Id,
                TimeZoneSidKey = 'GMT',
                LocaleSidKey = 'en_US',
                EmailEncodingKey = 'UTF-8',
                LanguageLocaleKey = 'en_US'
            );
            insert alice;
        }
        System.runAs(alice) {
            acc = new Account(Name = 'Revoke Test');
            insert acc;
            aliceNoteId = createNote();
            insert newLink(aliceNoteId, me.Id);
        }
        myNoteId = createNote();
        insert newLink(myNoteId, alice.Id);
    }

    private static Id createNote() {
        ContentNote note = new ContentNote(Title = 'Note', Content = Blob.valueOf('Body'));
        insert note;
        insert newLink(note.Id, acc.Id);
        return note.Id;
    }

    private static ContentDocumentLink newLink(Id noteId, Id entityId) {
        return new ContentDocumentLink(
            ContentDocumentId = noteId,
            LinkedEntityId = entityId,
            ShareType = 'V',
            Visibility = 'AllUsers'
        );
    }

    private static Note_Sharing_Rule__c createRule(String objectName) {
        Note_Sharing_Rule__c rule = new Note_Sharing_Rule__c(
            Source_User__c = alice.Id,
            Target_User__c = me.Id,
            Sharing_Direction__c = NoteSharingBatch.SHARE_BOTH_WAYS,
            Object_Name__c = objectName,
            Is_Active__c = true
        );
        insert rule;
        return rule;
    }

    private static Boolean isShared(Id noteId, Id userId) {
        return ![
            SELECT Id FROM ContentDocumentLink
            WHERE ContentDocumentId = :noteId AND LinkedEntityId = :userId
        ].isEmpty();
    }

    @IsTest
    static void narrowingToOneWayRemovesOnlyTheOtherDirection() {
        setUpNotes();
        Note_Sharing_Rule__c rule = createRule('Account');

        Test.startTest();
        rule.Sharing_Direction__c = NoteSharingBatch.SHARES_WITH;
        update rule;
        Test.stopTest();

        Assert.isFalse(isShared(myNoteId, alice.Id), 'My note should no longer be shared with Alice');
        Assert.isTrue(isShared(aliceNoteId, me.Id), 'Alice still shares with me');
        Assert.isTrue(isShared(myNoteId, acc.Id), 'The note must stay on its record');
    }

    @IsTest
    static void deactivatingRemovesShare() {
        setUpNotes();
        Note_Sharing_Rule__c rule = createRule('Account');

        Test.startTest();
        rule.Is_Active__c = false;
        update rule;
        Test.stopTest();

        Assert.isFalse(isShared(myNoteId, alice.Id));
    }

    @IsTest
    static void deletingRemovesShare() {
        setUpNotes();
        Note_Sharing_Rule__c rule = createRule('Account');

        Test.startTest();
        delete rule;
        Test.stopTest();

        Assert.isFalse(isShared(myNoteId, alice.Id));
    }

    @IsTest
    static void noteCoveredByAnotherRuleStaysShared() {
        setUpNotes();
        Contact con = new Contact(LastName = 'Other', AccountId = acc.Id);
        insert con;
        insert newLink(myNoteId, con.Id);
        Note_Sharing_Rule__c rule = createRule('Account');
        createRule('Contact');

        Test.startTest();
        delete rule;
        Test.stopTest();

        Assert.isTrue(isShared(myNoteId, alice.Id), 'The Contact rule still shares this note');
    }
}
