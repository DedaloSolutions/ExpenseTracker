import { HasEventsPipe } from './has-events.pipe';

describe('HasEventsPipe', () => {
  it('create an instance', () => {
    const pipe = new HasEventsPipe();
    expect(pipe).toBeTruthy();
  });
});
