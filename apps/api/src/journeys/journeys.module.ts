import { Module } from '@nestjs/common';
import { PushModule } from '../push/push.module.js';
import { RoutingModule } from '../routing/routing.module.js';
import { TrackingController } from '../tracking/tracking.controller.js';
import { TrackingService } from '../tracking/tracking.service.js';
import { JourneyEventsService } from './journey-events.service.js';
import { JourneyLinksService } from './journey-links.service.js';
import { JourneysController } from './journeys.controller.js';
import { JourneysService } from './journeys.service.js';
import { JourneyMonitorService } from './journey-monitor.service.js';
import { LeaveReminderService } from './leave-reminder.service.js';
import { RetentionService } from './retention.service.js';
import { StaleAlertService } from './stale-alert.service.js';

@Module({
  imports: [PushModule, RoutingModule],
  controllers: [JourneysController, TrackingController],
  providers: [
    JourneysService,
    JourneyLinksService,
    JourneyEventsService,
    TrackingService,
    LeaveReminderService,
    StaleAlertService,
    RetentionService,
    JourneyMonitorService,
  ],
})
export class JourneysModule {}
