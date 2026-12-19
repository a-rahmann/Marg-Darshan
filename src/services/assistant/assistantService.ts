import { hasLiveAmplifyOutputs } from '../aws/amplifyConfig';
import { getAmplifyDataClient } from '../aws/awsConnectivity';
import {
  AssistantChatTurn,
  AssistantJourneySnapshot,
  AssistantResponseOutcome,
  executeAssistantTurn,
} from './assistantLogic';
import {
  ActiveNavigationState,
  FullUserProfile,
  RouteOption,
  WeatherSummary,
} from '../../types/domain';

export * from './assistantLogic';

export async function askMargdarshanAssistant(params: {
  message: string;
  history: AssistantChatTurn[];
  profile: FullUserProfile;
  journeyDraft: AssistantJourneySnapshot;
  navigationState: ActiveNavigationState;
  latestComputedRoutes: RouteOption[];
  weather?: WeatherSummary;
}): Promise<AssistantResponseOutcome> {
  const awsReady = hasLiveAmplifyOutputs();

  return executeAssistantTurn({
    ...params,
    isAwsConfigured: awsReady,
    invokeBackend: awsReady
      ? async (input) => {
          const client = getAmplifyDataClient();
          const { data, errors } = await client.queries.askAssistant({
            message: input.message,
            conversationHistoryJson: input.conversationHistoryJson,
            activeJourneyJson: input.activeJourneyJson,
            language: input.language,
          });
          if (errors?.length) {
            throw new Error(errors[0].message);
          }
          if (!data) {
            throw new Error('Empty response from askAssistant query');
          }
          return {
            status: data.status,
            reply: data.reply,
            suggestedActionJson: data.suggestedActionJson,
          };
        }
      : undefined,
  });
}
