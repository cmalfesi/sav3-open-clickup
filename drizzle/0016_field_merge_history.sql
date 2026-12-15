-- Field merge markers exist only inside one atomic D1 batch. Ordinary edits still record transitions.
DROP TRIGGER CustomFieldValue_stage_insert;
--> statement-breakpoint
CREATE TRIGGER CustomFieldValue_stage_insert AFTER INSERT ON CustomFieldValue WHEN EXISTS(SELECT 1 FROM CustomField WHERE id=NEW.customFieldId AND type='DROPDOWN') AND json_type(NEW.value)='text' AND NOT EXISTS(SELECT 1 FROM CustomFieldRevision WHERE customFieldId=NEW.customFieldId AND writeKey LIKE 'field-merge:%') BEGIN
 INSERT INTO StageTransition(taskId,listId,toId,occurredAt,baseline,source,fieldId) SELECT NEW.taskId,t.listId,json_extract(NEW.value,'$'),CAST(strftime('%s','now') AS INTEGER)*1000,0,'system',NEW.customFieldId FROM Task t WHERE t.id=NEW.taskId;
END;
--> statement-breakpoint
DROP TRIGGER CustomFieldValue_stage_change;
--> statement-breakpoint
CREATE TRIGGER CustomFieldValue_stage_change AFTER UPDATE OF value ON CustomFieldValue WHEN OLD.value<>NEW.value AND EXISTS(SELECT 1 FROM CustomField WHERE id=NEW.customFieldId AND type='DROPDOWN') AND json_type(NEW.value)='text' AND NOT EXISTS(SELECT 1 FROM CustomFieldRevision WHERE customFieldId=NEW.customFieldId AND writeKey LIKE 'field-merge:%') BEGIN
 INSERT INTO StageTransition(taskId,listId,fromId,toId,occurredAt,baseline,source,fieldId) SELECT NEW.taskId,t.listId,json_extract(OLD.value,'$'),json_extract(NEW.value,'$'),CAST(strftime('%s','now') AS INTEGER)*1000,0,'system',NEW.customFieldId FROM Task t WHERE t.id=NEW.taskId;
END;
--> statement-breakpoint
DROP TRIGGER CustomFieldValue_stage_clear;
--> statement-breakpoint
CREATE TRIGGER CustomFieldValue_stage_clear AFTER DELETE ON CustomFieldValue WHEN EXISTS(SELECT 1 FROM CustomField WHERE id=OLD.customFieldId AND type='DROPDOWN') AND NOT EXISTS(SELECT 1 FROM CustomFieldRevision WHERE customFieldId=OLD.customFieldId AND writeKey LIKE 'field-merge:%') BEGIN
 INSERT INTO StageTransition(taskId,listId,fromId,toId,occurredAt,baseline,source,fieldId) SELECT OLD.taskId,t.listId,json_extract(OLD.value,'$'),'__empty__',CAST(strftime('%s','now') AS INTEGER)*1000,0,'system',OLD.customFieldId FROM Task t WHERE t.id=OLD.taskId;
END;
