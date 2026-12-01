use rand::seq::SliceRandom;
use rand::thread_rng;
use std::collections::HashSet;

use crate::types::{QueueItem, RepeatMode};

/// What `Queue::remove_item` did, so the caller can react (for example when the playing track was removed).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct RemoveOutcome {
    /// The id existed and was removed.
    pub removed: bool,
    /// The removed item was the current one. `current_item()` now points at the item
    /// that followed it (if any); nothing has been started.
    pub removed_current: bool,
}

pub struct Queue {
    items: Vec<QueueItem>,
    play_order: Vec<usize>,
    current_index: Option<usize>, // index into play_order
    shuffle: bool,
    repeat: RepeatMode,
    revision: u64,
    next_id: u64,
    exhausted: bool,
}

impl Default for Queue {
    fn default() -> Self {
        Self::new()
    }
}

impl Queue {
    pub fn new() -> Self {
        Self {
            items: Vec::new(),
            play_order: Vec::new(),
            current_index: None,
            shuffle: false,
            repeat: RepeatMode::Off,
            revision: 0,
            next_id: 1,
            exhausted: true,
        }
    }

    pub fn len(&self) -> usize {
        self.items.len()
    }

    pub fn is_empty(&self) -> bool {
        self.items.is_empty()
    }

    pub fn revision(&self) -> u64 {
        self.revision
    }

    pub fn current_item(&self) -> Option<&QueueItem> {
        self.current_index
            .and_then(|idx| self.play_order.get(idx))
            .and_then(|&item_idx| self.items.get(item_idx))
    }

    pub fn current_item_id(&self) -> Option<u64> {
        self.current_item().map(|it| it.id)
    }

    pub fn current_queue_index(&self) -> Option<usize> {
        self.current_index
    }

    pub fn is_exhausted(&self) -> bool {
        self.exhausted
    }

    pub fn upcoming_items(&self) -> Vec<QueueItem> {
        let start = match self.current_index {
            Some(index) => index + 1,
            None if !self.exhausted => 0,
            None => self.play_order.len(),
        };
        self.play_order
            .iter()
            .skip(start)
            .filter_map(|&item_index| self.items.get(item_index).cloned())
            .collect()
    }

    pub fn set_repeat(&mut self, mode: RepeatMode) {
        self.repeat = mode;
    }

    pub fn repeat_mode(&self) -> RepeatMode {
        self.repeat
    }

    pub fn is_shuffle(&self) -> bool {
        self.shuffle
    }

    pub fn set_shuffle(&mut self, enabled: bool) {
        if self.shuffle == enabled {
            return;
        }

        self.shuffle = enabled;
        if self.items.is_empty() {
            return;
        }

        let current_item_idx = self
            .current_index
            .and_then(|idx| self.play_order.get(idx).copied());

        if self.shuffle {
            // Build shuffled play_order
            let mut order: Vec<usize> = (0..self.items.len()).collect();
            let mut rng = thread_rng();
            order.shuffle(&mut rng);

            // Keep current playing track at position 0 in play_order
            if let Some(cur) = current_item_idx {
                if let Some(pos) = order.iter().position(|&x| x == cur) {
                    order.remove(pos);
                    order.insert(0, cur);
                }
                self.current_index = Some(0);
            }
            self.play_order = order;
        } else {
            // Unshuffled: sequential order 0..N-1
            self.play_order = (0..self.items.len()).collect();
            if let Some(cur) = current_item_idx {
                self.current_index = Some(cur);
            }
        }
        self.revision += 1;
    }

    pub fn load(&mut self, mut items: Vec<QueueItem>, start_index: Option<usize>) {
        for item in &mut items {
            if item.id == 0 {
                item.id = self.next_id;
                self.next_id += 1;
            } else if item.id >= self.next_id {
                self.next_id = item.id + 1;
            }
        }

        self.items = items;
        self.rebuild_order();
        self.exhausted = self.items.is_empty();

        if let Some(idx) = start_index {
            if idx < self.items.len() {
                if self.shuffle {
                    let position = self.play_order.iter().position(|&x| x == idx);
                    if let Some(position) = position {
                        self.play_order.swap(0, position);
                    }
                    self.current_index = Some(0);
                } else {
                    self.current_index = Some(idx);
                }
            } else {
                self.current_index = None;
            }
        } else if !self.items.is_empty() {
            self.current_index = Some(0);
        } else {
            self.current_index = None;
        }

        self.revision += 1;
    }

    pub fn play_item(&mut self, queue_item_id: u64) -> Option<&QueueItem> {
        let item_idx = self.items.iter().position(|it| it.id == queue_item_id)?;
        let order_idx = self.play_order.iter().position(|&x| x == item_idx)?;
        if self.current_index != Some(order_idx) || self.exhausted {
            self.revision += 1;
        }
        self.current_index = Some(order_idx);
        self.exhausted = false;
        self.current_item()
    }

    pub fn clear_current(&mut self) {
        if self.current_index.take().is_some() {
            self.exhausted = self.items.is_empty();
            self.revision += 1;
        }
    }

    pub fn enqueue(&mut self, mut item: QueueItem) -> u64 {
        self.prepare_for_enqueue();
        item.id = self.allocate_id();
        let id = item.id;
        let item_index = self.items.len();
        self.items.push(item);
        self.play_order.push(item_index);
        self.revision += 1;
        id
    }

    pub fn play_next(&mut self, mut item: QueueItem) -> u64 {
        self.prepare_for_enqueue();
        item.id = self.allocate_id();
        let id = item.id;
        let item_index = self.items.len();
        self.items.push(item);
        let insert_at = self.current_index.map_or(0, |index| index + 1);
        self.play_order.insert(insert_at, item_index);
        self.revision += 1;
        id
    }

    /// Reorders only future items. A revision check prevents a stale frontend snapshot from
    /// overwriting queue progression or another queue mutation.
    pub fn reorder_upcoming(&mut self, item_ids: &[u64], expected_revision: u64) -> Result<(), String> {
        if expected_revision != self.revision {
            return Err("The queue changed before the reorder could be applied".to_string());
        }

        let start = self.current_index.map_or(0, |index| index + 1);
        let existing: Vec<usize> = self.play_order.iter().skip(start).copied().collect();
        if existing.len() != item_ids.len() {
            return Err("The reorder must include every upcoming queue item".to_string());
        }

        let requested: Option<Vec<usize>> = item_ids
            .iter()
            .map(|id| self.items.iter().position(|item| item.id == *id))
            .collect();
        let Some(requested) = requested else {
            return Err("The reorder contains an unknown queue item".to_string());
        };
        if requested.iter().copied().collect::<HashSet<_>>() != existing.iter().copied().collect() {
            return Err("The reorder may only change the order of upcoming items".to_string());
        }

        let mut order = self.play_order[..start].to_vec();
        order.extend(requested);
        if order != self.play_order {
            self.play_order = order;
            self.revision += 1;
        }
        Ok(())
    }

    /// Removes future items while retaining the current item and previous queue history.
    /// If there is no current item, the exhausted queue is cleared in full.
    pub fn clear_upcoming(&mut self) -> usize {
        let keep_order = self.current_index.map_or_else(Vec::new, |index| self.play_order[..=index].to_vec());
        let mut keep_item = vec![false; self.items.len()];
        for &item_index in &keep_order {
            keep_item[item_index] = true;
        }

        let old_len = self.items.len();
        let mut remap = vec![usize::MAX; old_len];
        let mut retained = Vec::with_capacity(keep_order.len());
        for (old_index, item) in self.items.drain(..).enumerate() {
            if keep_item[old_index] {
                remap[old_index] = retained.len();
                retained.push(item);
            }
        }

        let removed = old_len - retained.len();
        if removed == 0 {
            self.exhausted = self.current_index.is_none();
            return 0;
        }

        self.items = retained;
        self.play_order = keep_order.iter().map(|&index| remap[index]).collect();
        self.current_index = self.current_index.map(|_| self.play_order.len() - 1);
        self.exhausted = self.current_index.is_none();
        self.revision += 1;
        removed
    }

    fn prepare_for_enqueue(&mut self) {
        if self.exhausted {
            self.items.clear();
            self.play_order.clear();
            self.current_index = None;
            self.exhausted = false;
        }
    }

    fn allocate_id(&mut self) -> u64 {
        loop {
            let id = self.next_id;
            self.next_id = self.next_id.wrapping_add(1).max(1);
            if !self.items.iter().any(|item| item.id == id) {
                return id;
            }
        }
    }

    /// Natural advance, used when a track finishes by itself. Repeat One replays the same track.
    #[allow(clippy::should_implement_trait)]
    pub fn next(&mut self) -> Option<&QueueItem> {
        if self.items.is_empty() {
            return None;
        }

        match self.repeat {
            RepeatMode::One => self.current_item(),
            RepeatMode::All => {
                let cur = self.current_index.unwrap_or(0);
                let next = Some((cur + 1) % self.play_order.len());
                if self.current_index != next || self.exhausted {
                    self.revision += 1;
                }
                self.current_index = next;
                self.exhausted = false;
                self.current_item()
            }
            RepeatMode::Off => {
                let cur = self.current_index.unwrap_or(0);
                if cur + 1 < self.play_order.len() {
                    self.current_index = Some(cur + 1);
                    self.exhausted = false;
                    self.revision += 1;
                    self.current_item()
                } else {
                    // Reached end of queue
                    self.current_index = None;
                    self.exhausted = true;
                    self.revision += 1;
                    None
                }
            }
        }
    }

    /// Advance requested by the user (Next button). Unlike `next()`, Repeat One does not trap
    /// the user on the same track: it behaves like Repeat All. At the end of the queue with
    /// repeat off it returns `None` and leaves nothing current.
    pub fn skip_next(&mut self) -> Option<&QueueItem> {
        if self.items.is_empty() {
            return None;
        }
        let last = self.play_order.len() - 1;
        match self.current_index {
            None => self.current_index = Some(0),
            Some(cur) if cur < last => self.current_index = Some(cur + 1),
            Some(_) if self.repeat == RepeatMode::Off => {
                self.current_index = None;
                self.exhausted = true;
                self.revision += 1;
                return None;
            }
            Some(_) => self.current_index = Some(0),
        }
        self.exhausted = false;
        self.revision += 1;
        self.current_item()
    }

    /// Moves to the following item without wrapping or repeating. Returns `None` (and does
    /// not move) at the end. Used to hop over unplayable tracks without looping forever.
    pub fn step_forward(&mut self) -> Option<&QueueItem> {
        let cur = self.current_index?;
        if cur + 1 < self.play_order.len() {
            self.current_index = Some(cur + 1);
            self.exhausted = false;
            self.revision += 1;
            self.current_item()
        } else {
            None
        }
    }

    pub fn previous(&mut self) -> Option<&QueueItem> {
        if self.items.is_empty() {
            return None;
        }

        let cur = self.current_index.unwrap_or(0);
        if cur > 0 {
            self.current_index = Some(cur - 1);
        } else if self.repeat == RepeatMode::All {
            self.current_index = Some(self.play_order.len() - 1);
        } else {
            return None;
        }
        self.exhausted = false;
        self.revision += 1;
        self.current_item()
    }

    pub fn clear(&mut self) {
        self.items.clear();
        self.play_order.clear();
        self.current_index = None;
        self.exhausted = true;
        self.revision += 1;
    }

    /// Removes an item without disturbing what is playing: `current` follows the item's
    /// identity, and the shuffle order of the remaining items is preserved.
    pub fn remove_item(&mut self, queue_item_id: u64) -> RemoveOutcome {
        let Some(item_idx) = self.items.iter().position(|it| it.id == queue_item_id) else {
            return RemoveOutcome::default();
        };
        let order_pos = self
            .play_order
            .iter()
            .position(|&x| x == item_idx)
            .expect("every item appears in play_order");

        self.items.remove(item_idx);
        self.play_order.remove(order_pos);
        for entry in &mut self.play_order {
            if *entry > item_idx {
                *entry -= 1;
            }
        }

        let mut removed_current = false;
        if let Some(cur) = self.current_index {
            if order_pos < cur {
                self.current_index = Some(cur - 1);
            } else if order_pos == cur {
                removed_current = true;
                // The next item slid into this slot; if there is none, nothing is current.
                self.current_index = if cur < self.play_order.len() { Some(cur) } else { None };
            }
        }

        self.revision += 1;
        if self.current_index.is_some() {
            self.exhausted = false;
        } else if removed_current || self.items.is_empty() {
            self.exhausted = true;
        }
        RemoveOutcome { removed: true, removed_current }
    }

    fn rebuild_order(&mut self) {
        if self.shuffle {
            let mut order: Vec<usize> = (0..self.items.len()).collect();
            let mut rng = thread_rng();
            order.shuffle(&mut rng);
            self.play_order = order;
        } else {
            self.play_order = (0..self.items.len()).collect();
        }

        if let Some(idx) = self.current_index {
            if idx >= self.play_order.len() {
                self.current_index = if self.play_order.is_empty() {
                    None
                } else {
                    Some(self.play_order.len() - 1)
                };
            }
        }
    }
}
