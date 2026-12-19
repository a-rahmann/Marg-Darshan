import { Share } from 'react-native';
import { PlaceCandidate } from '../../types/domain';
import { buildLocationShareMessage } from './shareLocationFormatter';

export { buildLocationShareMessage };

export async function shareLocation(
  place: Pick<PlaceCandidate, 'label' | 'address' | 'latitude' | 'longitude'>
): Promise<boolean> {
  const payload = buildLocationShareMessage(place);
  try {
    const res = await Share.share({
      title: payload.title,
      message: payload.message,
      url: payload.url,
    });
    return res.action !== Share.dismissedAction;
  } catch {
    return false;
  }
}
