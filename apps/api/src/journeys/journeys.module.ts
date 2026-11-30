import { Module } from '@nestjs/common';
import { PushModule } from '../push/push.module.js';
import { TrackingController } from '../tracking/tracking.controller.js';
import { TrackingService } from '../tracking/tracking.service.js';
import { JourneyEventsService } from './journey-events.service.js';
import { JourneyLinksService } from './journey-links.service.js';
import { JourneysController } from './journeys.controller.js';
import { JourneysService } from './journeys.service.js';

@Module({
  imports: [PushModule],
  controllers: [JourneysController, TrackingController],
  providers: [JourneysService, JourneyLinksService, JourneyEventsService, TrackingService],
})
export class JourneysModule {}
