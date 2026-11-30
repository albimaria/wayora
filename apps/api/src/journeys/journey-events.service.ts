import { Injectable } from '@nestjs/common';
import { filter, map, Observable, Subject } from 'rxjs';
import type { JourneyView } from './journeys.service.js';

interface JourneyEvent {
  journeyId: string;
  journey: JourneyView;
}

/**
 * In-process publish/subscribe for live journey updates. Fine for a single API
 * instance; with several instances this would move to Redis pub/sub.
 */
@Injectable()
export class JourneyEventsService {
  private readonly events = new Subject<JourneyEvent>();

  publish(journey: JourneyView): void {
    this.events.next({ journeyId: journey.id, journey });
  }

  updates(journeyId: string): Observable<JourneyView> {
    return this.events.pipe(
      filter((event) => event.journeyId === journeyId),
      map((event) => event.journey),
    );
  }
}
