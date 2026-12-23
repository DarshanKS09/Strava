import { Link } from 'react-router-dom';
import type { Activity } from '../types';
import { formatDuration, formatPace } from '../services/stats';
import { activityTitle, dateGroupLabel, formatClock } from '../utils/activity';
import RouteThumbnail from './RouteThumbnail';

interface Props {
  activity: Activity;
  authorName: string;
}

export default function ActivityCard({ activity, authorName }: Props) {
  const initial = authorName.trim().charAt(0).toUpperCase() || 'R';

  return (
    <Link to={`/activity/${activity.id}`} className="activity-card">
      <div className="activity-card-head">
        <div className="avatar avatar-sm">{initial}</div>
        <div className="activity-card-author">
          <div className="author-name">{authorName}</div>
          <div className="activity-card-sub">
            {activityTitle(activity.startTime)} · {dateGroupLabel(activity.startTime)} · {formatClock(activity.startTime)}
          </div>
        </div>
      </div>
      <div className="activity-card-body">
        <div className="activity-card-metrics">
          <div className="metric-primary">
            <span className="metric-value">{(activity.distanceMeters / 1000).toFixed(2)}</span>
            <span className="metric-unit">km</span>
          </div>
          <div className="activity-card-stats">
            <div className="mini-stat">
              <span className="mini-label">Time</span>
              <span className="mini-value">{formatDuration(activity.durationMs)}</span>
            </div>
            <div className="mini-stat">
              <span className="mini-label">Pace</span>
              <span className="mini-value">{formatPace(activity.avgPaceMinPerKm)} /km</span>
            </div>
            <div className="mini-stat">
              <span className="mini-label">Elev</span>
              <span className="mini-value">{Math.round(activity.elevationGainM)} m</span>
            </div>
          </div>
        </div>
        <div className="activity-card-thumb">
          <RouteThumbnail points={activity.route} height={92} />
        </div>
      </div>
    </Link>
  );
}
