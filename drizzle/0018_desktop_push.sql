CREATE TABLE PushPreference (
 userId TEXT PRIMARY KEY NOT NULL REFERENCES User(id) ON DELETE CASCADE,
 scheduler INTEGER NOT NULL DEFAULT 1, watcher INTEGER NOT NULL DEFAULT 1,
 aiClaim INTEGER NOT NULL DEFAULT 1, aiUpdate INTEGER NOT NULL DEFAULT 1,
 assigned INTEGER NOT NULL DEFAULT 1, mentions INTEGER NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE TABLE PushSubscription (
 id TEXT PRIMARY KEY NOT NULL,userId TEXT NOT NULL REFERENCES User(id) ON DELETE CASCADE,
 deviceId TEXT NOT NULL,sessionId TEXT,endpoint TEXT NOT NULL UNIQUE,p256dh TEXT NOT NULL,auth TEXT NOT NULL,
 origin TEXT NOT NULL,createdAt INTEGER NOT NULL,lastTestAt INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX PushSubscription_user ON PushSubscription(userId);
--> statement-breakpoint
CREATE UNIQUE INDEX PushSubscription_device ON PushSubscription(deviceId);
--> statement-breakpoint
CREATE TABLE PushEvent (
 id TEXT PRIMARY KEY NOT NULL,userId TEXT NOT NULL REFERENCES User(id) ON DELETE CASCADE,
 taskId TEXT REFERENCES Task(id) ON DELETE CASCADE,kind TEXT NOT NULL,body TEXT NOT NULL,
 createdAt INTEGER NOT NULL,expanded INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX PushEvent_pending ON PushEvent(expanded,createdAt);
--> statement-breakpoint
CREATE TABLE PushDelivery (
 eventId TEXT NOT NULL REFERENCES PushEvent(id) ON DELETE CASCADE,
 subscriptionId TEXT NOT NULL REFERENCES PushSubscription(id) ON DELETE CASCADE,
 attempts INTEGER NOT NULL DEFAULT 0,nextAt INTEGER NOT NULL,leaseUntil INTEGER NOT NULL DEFAULT 0,
 claim TEXT,done INTEGER NOT NULL DEFAULT 0,lastStatus INTEGER
);
--> statement-breakpoint
CREATE UNIQUE INDEX PushDelivery_pair ON PushDelivery(eventId,subscriptionId);
--> statement-breakpoint
CREATE INDEX PushDelivery_due ON PushDelivery(done,nextAt);
--> statement-breakpoint
CREATE TRIGGER PushNotification AFTER INSERT ON Notification
WHEN NEW.type IN ('reminder','assigned','mention') BEGIN
 INSERT OR IGNORE INTO PushEvent(id,userId,taskId,kind,body,createdAt)
 VALUES('notification:'||NEW.id,NEW.userId,NEW.taskId,
 CASE NEW.type WHEN 'reminder' THEN 'scheduler' WHEN 'mention' THEN 'mentions' ELSE 'assigned' END,
 NEW.body,CAST(unixepoch('subsec')*1000 AS INTEGER));
END;
--> statement-breakpoint
CREATE TRIGGER PushWatcher AFTER INSERT ON ChangeEvent WHEN NEW.taskId IS NOT NULL BEGIN
 INSERT OR IGNORE INTO PushEvent(id,userId,taskId,kind,body,createdAt)
 SELECT 'watcher:'||NEW.seq||':'||w.userId,w.userId,NEW.taskId,'watcher','Se actualizó una tarea que seguís.',NEW.createdAt
 FROM TaskWatcher w JOIN AccountAccess a ON a.userId=w.userId AND a.enabled=1
 WHERE w.taskId=NEW.taskId AND w.userId IS NOT NEW.actorId;
END;
--> statement-breakpoint
CREATE TRIGGER PushAi AFTER INSERT ON Activity
WHEN NEW.type='ai_work' AND json_valid(NEW.data) AND json_extract(NEW.data,'$.operation') IN
 ('ai.claim','ai.progress','ai.question','ai.artifact','ai.complete','ai.fail','ai.manual','ai.ack_cancel') BEGIN
 INSERT OR IGNORE INTO PushEvent(id,userId,taskId,kind,body,createdAt)
 SELECT 'ai:'||NEW.id||':'||u.id,u.id,NEW.taskId,
 CASE json_extract(NEW.data,'$.operation') WHEN 'ai.claim' THEN 'aiClaim' ELSE 'aiUpdate' END,
 CASE json_extract(NEW.data,'$.operation') WHEN 'ai.claim' THEN 'La IA tomó la tarea.'
 WHEN 'ai.complete' THEN 'La IA entregó un resultado.' WHEN 'ai.question' THEN 'La IA necesita tu respuesta.'
 WHEN 'ai.fail' THEN 'La IA informó un error.' ELSE 'Se actualizó la ejecución con IA.' END,
 CAST(unixepoch('subsec')*1000 AS INTEGER)
 FROM User u JOIN AccountAccess a ON a.userId=u.id AND a.enabled=1 JOIN AiTaskWork ai ON ai.taskId=NEW.taskId
 WHERE (u.id IS NOT NEW.userId OR json_extract(NEW.data,'$.actorKind')='agent') AND (
 u.id=json_extract(ai.document,'$.reviewerId') OR
 EXISTS(SELECT 1 FROM json_each(ai.document,'$.requests') q WHERE json_extract(q.value,'$.createdBy')=u.id) OR
 EXISTS(SELECT 1 FROM TaskAssignee t WHERE t.taskId=NEW.taskId AND t.userId=u.id) OR
 EXISTS(SELECT 1 FROM TaskWatcher w WHERE w.taskId=NEW.taskId AND w.userId=u.id));
END;
