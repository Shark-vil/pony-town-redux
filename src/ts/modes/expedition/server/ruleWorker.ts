import { serve } from '../../../server/scripts/worker';
import { initialize } from './rules';

serve(initialize);
